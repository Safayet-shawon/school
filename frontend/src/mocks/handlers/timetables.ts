import { http, HttpResponse } from 'msw';
import type {
  Occupancy,
  SuggestionRequest,
  TimetableCheckRequest,
  TimetableCreate,
  TimetableEntry,
  TimetablePublication,
  TimetableReview,
  TimetableUpdate,
  TimetableWithdrawal,
} from '@/api/types';
import { isCalendarDay } from '@/shared/calendar-day';
import { addDays, timesOverlap } from '@/shared/school-time';
import { clock, today } from '../clock';
import { audit, record } from '../data/audit';
import { endCovers } from '../data/covers';
import { yearClosed } from '../data/links';
import { plain } from '../data/names';
import { reachesCourse, sectionBy, spanOf, stateOf, templateBy } from '../data/schedule';
import {
  checkFor,
  countOf,
  openDraft,
  seesTimetable,
  timetableActions,
  timetableSummary,
  timetableView,
} from '../data/timetables';
import type { Dataset, TimetableEventRow, TimetableRow } from '../data/types';
import {
  bodyOf,
  fieldsProblem,
  missing,
  nextId,
  open,
  outOfScope,
  paginate,
  problem,
  queryOf,
  reasonNeeded,
  reasonOf,
  stale,
  url,
  type Context,
} from '../http';
import {
  coursesOf,
  endedCovers,
  findConflicts,
  lessonsElsewhere,
  suggestLessons,
  templateFits,
  timetableName,
  windowOf,
} from '../rules/scheduling';

const locked = () => problem(409, 'record_locked', 'This academic year is closed');
const clashes = (count: number) =>
  problem(409, 'schedule_conflict', 'Something still clashes', { count: String(count) });

const scoped = { everywhere: false };

/** One answer for "outside your part" and "does not exist", so nothing can be probed. */
function find(context: Context, data: Dataset, id: unknown) {
  const row = data.timetables.find((item) => item.id === id);
  return row && seesTimetable(data, context.session, row) ? row : undefined;
}

function note(
  context: Context,
  row: TimetableRow,
  action: TimetableEventRow['action'],
  reason = '',
) {
  row.version += 1;
  row.updatedAt = clock.now;
  const last = row.events.at(-1);
  // Saving a draft ten times in a row is one line, with the time of the last one.
  if (action === 'saved' && last?.action === 'saved' && last.actorId === context.session.user.id) {
    last.at = clock.now;
    return;
  }
  row.events.push({
    at: clock.now,
    actorId: context.session.user.id,
    action,
    ...(reason ? { reason } : {}),
  });
}

/** Entries that name records which do not exist are refused. Anything else may stay in a draft. */
function entriesFrom(data: Dataset, sent: unknown, before: readonly TimetableEntry[]) {
  if (!Array.isArray(sent) || sent.length > 200) return undefined;
  const seen = new Set<string>();
  const entries: TimetableEntry[] = [];
  for (const { id, weekday, periodId, subjectId, teacherId, roomId } of sent as TimetableEntry[]) {
    const known =
      Number.isInteger(weekday) &&
      weekday >= 0 &&
      weekday <= 6 &&
      typeof periodId === 'string' &&
      data.subjects.some((row) => row.id === subjectId) &&
      (teacherId === null || data.members.some((row) => row.userId === teacherId)) &&
      (roomId === null || data.rooms.some((row) => row.id === roomId));
    if (!known || seen.has(id)) return undefined;
    seen.add(id);
    entries.push({
      id: before.some((row) => row.id === id) ? id : String(id),
      weekday,
      periodId,
      subjectId,
      teacherId,
      roomId,
    });
  }
  return entries;
}

const badEntries = () =>
  problem(422, 'validation_failed', 'A lesson names something that does not exist', {
    entries: 'unknown',
  });

const mostPublications = 60;
const longestNote = 500;

/**
 * A publication as the contract describes it, or an answer that says what is wrong. Nothing is
 * cut to size: whoever sends more than allowed has to learn that none of it was published.
 */
async function publicationFrom(request: Request) {
  const body = await bodyOf<Partial<TimetablePublication> | null>(request).catch(() => null);
  const items: unknown = body?.items;
  if (!Array.isArray(items) || items.length === 0) return fieldsProblem({ items: 'required' });
  if (items.length > mostPublications) return fieldsProblem({ items: 'too_many_routines' });
  const wellFormed = (items as (Partial<TimetablePublication['items'][number]> | null)[]).every(
    (item) => typeof item?.id === 'string' && item.id !== '' && Number.isInteger(item.version),
  );
  if (!wellFormed) return fieldsProblem({ items: 'unknown' });
  const effectiveFrom = body?.effectiveFrom;
  if (!isCalendarDay(effectiveFrom)) return fieldsProblem({ effectiveFrom: 'required' });
  const note: unknown = body?.note ?? '';
  if (typeof note !== 'string') return fieldsProblem({ note: 'unknown' });
  if (note.length > longestNote) return fieldsProblem({ note: 'too_long' });
  return { items: items as TimetablePublication['items'], effectiveFrom, note };
}

/** Tells everyone who teaches in a routine that it changed. */
function tellTeachers(data: Dataset, rows: readonly TimetableRow[], from: string) {
  const teachers = new Set(
    rows.flatMap((row) => row.entries.map((entry) => entry.teacherId)).filter((id) => id !== null),
  );
  for (const userId of teachers) {
    data.notifications.unshift({
      id: nextId(data, 'ntf'),
      kind: 'timetable',
      title: {
        en: `Your routine changes from ${from}`,
        bn: `${from} থেকে আপনার রুটিন বদলাচ্ছে`,
      },
      at: clock.now,
      target: 'routines',
      to: { userId },
    });
  }
}

const reading = [
  http.get(url('/timetables'), async (info) => {
    const context = await open(info, 'timetables.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const state = params.get('state');
    const level = (row: TimetableRow) =>
      data.classes.find((item) => item.id === sectionBy(data, row.sectionId)!.classId)!.level;
    const rows = data.timetables
      .filter((row) => {
        const section = sectionBy(data, row.sectionId)!;
        return (
          seesTimetable(data, context.session, row) &&
          (['yearId', 'classId', 'shiftId', 'campusId'] as const).every(
            (key) => !params.get(key) || section[key] === params.get(key),
          ) &&
          (!params.get('sectionId') || row.sectionId === params.get('sectionId')) &&
          (!state || stateOf(data, row) === state)
        );
      })
      .sort(
        (a, b) =>
          level(a) - level(b) ||
          sectionBy(data, a.sectionId)!.code.localeCompare(sectionBy(data, b.sectionId)!.code) ||
          b.revision - a.revision,
      );
    const page = paginate(context.empty ? [] : rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => timetableSummary(data, context.session, row)),
    });
  }),

  http.get(url('/timetables/:timetableId'), async (info) => {
    const context = await open(info, 'timetables.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = find(context, data, info.params.timetableId);
    return row ? HttpResponse.json(timetableView(data, context.session, row)) : missing();
  }),

  http.get(url('/timetables/:timetableId/occupancy'), async (info) => {
    const context = await open(info, 'timetables.manage', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = find(context, data, info.params.timetableId);
    const section = row && sectionBy(data, row.sectionId);
    if (!row || !reachesCourse(context.session, 'timetables.manage', section)) return missing();
    const teachers = new Set(coursesOf(data, row.sectionId).flatMap((item) => item.teacherIds));
    const rooms = new Set(
      data.rooms.filter((room) => room.campusId === section!.campusId).map((room) => room.id),
    );
    const window = windowOf(data, row.sectionId, today());
    const shift = data.shifts.find((item) => item.id === section!.shiftId);
    const found: Occupancy[] = [];
    for (const lesson of lessonsElsewhere(data, row, window)) {
      if (lesson.draft) continue;
      const { weekday, startsAt, endsAt, teacherId, roomId } = lesson;
      const time = { weekday, startsAt, endsAt, strength: 'blocked' as const };
      if (teacherId && teachers.has(teacherId)) {
        found.push({ kind: 'teacher', recordId: teacherId, ...time });
      }
      if (roomId && rooms.has(roomId)) found.push({ kind: 'room', recordId: roomId, ...time });
    }
    for (const { kind, recordId, weekday, startsAt, endsAt, strength } of data.availability) {
      if (kind === 'section') continue;
      if ((kind === 'teacher' ? teachers : rooms).has(recordId)) {
        found.push({ kind, recordId, weekday, startsAt, endsAt, strength });
      }
    }
    // Only what can meet a lesson of this shift. The rest of someone's day is not needed here.
    return HttpResponse.json(found.filter((item) => !shift || timesOverlap(item, shift)));
  }),
];

const drafting = [
  http.post(url('/timetables'), async (info) => {
    const context = await open(info, 'timetables.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<TimetableCreate>(info.request);
    return context.change((data) => {
      const section = sectionBy(data, body.sectionId);
      if (!section || !reachesCourse(context.session, 'timetables.manage', section)) {
        return missing();
      }
      if (yearClosed(data, section.yearId)) return locked();
      const fields: Record<string, string> = {};
      if (section.status !== 'active') fields.sectionId = 'unavailable';
      else if (openDraft(data, section.id)) {
        return problem(409, 'conflict', 'A draft is already open', { sectionId: 'draft_exists' });
      }
      const template = templateBy(data, body.templateId);
      if (template?.status !== 'active' || !templateFits(template, section)) {
        fields.templateId = 'required';
      }
      const source = body.copyFromId ? find(context, data, body.copyFromId) : undefined;
      if (body.copyFromId && source?.sectionId !== section.id) fields.copyFromId = 'unknown';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const row: TimetableRow = {
        id: nextId(data, 'ttb'),
        version: 1,
        revision:
          Math.max(
            0,
            ...data.timetables
              .filter((item) => item.sectionId === section.id)
              .map((item) => item.revision),
          ) + 1,
        status: 'draft',
        sectionId: section.id,
        templateId: body.templateId,
        entries: (source?.entries ?? []).map((entry) => ({ ...entry, id: nextId(data, 'ent') })),
        effectiveFrom: null,
        effectiveTo: null,
        updatedAt: clock.now,
        changedById: context.session.user.id,
        events: [{ at: clock.now, actorId: context.session.user.id, action: 'created' }],
      };
      data.timetables.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'timetable',
        resourceId: row.id,
        resourceName: timetableName(data, row),
        changes: [{ field: 'revision', before: null, after: plain(String(row.revision)) }],
      });
      return HttpResponse.json(timetableView(data, context.session, row), { status: 201 });
    });
  }),

  http.put(url('/timetables/:timetableId'), async (info) => {
    const context = await open(info, 'timetables.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<TimetableUpdate>(info.request);
    return context.change((data) => {
      const row = find(context, data, info.params.timetableId);
      if (!row) return missing();
      const section = sectionBy(data, row.sectionId)!;
      if (!reachesCourse(context.session, 'timetables.manage', section)) return outOfScope();
      if (yearClosed(data, section.yearId)) return locked();
      if (row.version !== body.version) return stale();
      if (row.status !== 'draft') {
        return problem(409, 'conflict', 'Only a draft can be changed', { status: 'not_draft' });
      }
      const template = templateBy(data, body.templateId);
      if (!templateFits(template, section)) return fieldsProblem({ templateId: 'required' });
      const entries = entriesFrom(data, body.entries, row.entries);
      if (!entries) return badEntries();
      const known = new Set(row.entries.map((entry) => entry.id));
      const next = entries.map((entry) =>
        known.has(entry.id) ? entry : { ...entry, id: nextId(data, 'ent') },
      );
      const changed =
        row.templateId !== body.templateId || JSON.stringify(row.entries) !== JSON.stringify(next);
      if (changed) {
        const before = row.entries.length;
        row.entries = next;
        row.templateId = body.templateId;
        row.changedById = context.session.user.id;
        note(context, row, 'saved');
        audit(data, context.session, {
          action: 'updated',
          resource: 'timetable',
          resourceId: row.id,
          resourceName: timetableName(data, row),
          changes: [
            { field: 'lessons', before: plain(String(before)), after: plain(String(next.length)) },
          ],
        });
      }
      return HttpResponse.json(timetableView(data, context.session, row));
    });
  }),

  http.delete(url('/timetables/:timetableId'), async (info) => {
    const context = await open(info, 'timetables.manage', scoped);
    if (context instanceof Response) return context;
    return context.change((data) => {
      const row = find(context, data, info.params.timetableId);
      if (!row) return missing();
      if (!timetableActions(data, context.session, row).includes('discard')) {
        return problem(409, 'conflict', 'Only a draft can be discarded', { status: 'not_draft' });
      }
      audit(data, context.session, {
        action: 'deleted',
        resource: 'timetable',
        resourceId: row.id,
        resourceName: timetableName(data, row),
        changes: [{ field: 'revision', before: plain(String(row.revision)), after: null }],
      });
      data.timetables.splice(data.timetables.indexOf(row), 1);
      return new HttpResponse(null, { status: 204 });
    });
  }),

  http.post(url('/timetables/check'), async (info) => {
    const context = await open(info, 'timetables.view', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<TimetableCheckRequest>(info.request);
    const data = context.read();
    const candidate = candidateFrom(context, data, body);
    if (candidate instanceof Response) return candidate;
    const from = isCalendarDay(body.effectiveFrom) ? body.effectiveFrom : undefined;
    const window = windowOf(data, candidate.sectionId, today(), from);
    const conflicts = checkFor(data, context.session, candidate, window);
    return HttpResponse.json({
      conflicts,
      blocking: countOf(conflicts, 'blocking'),
      warnings: countOf(conflicts, 'warning'),
    });
  }),

  http.post(url('/timetables/suggestions'), async (info) => {
    const context = await open(info, 'timetables.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<SuggestionRequest>(info.request);
    const data = context.read();
    const candidate = candidateFrom(context, data, body);
    if (candidate instanceof Response) return candidate;
    if (
      !reachesCourse(context.session, 'timetables.manage', sectionBy(data, candidate.sectionId))
    ) {
      return outOfScope();
    }
    const window = windowOf(data, candidate.sectionId, today());
    return HttpResponse.json(
      context.empty ? [] : suggestLessons(data, candidate, window, body.slot),
    );
  }),
];

/** The routine on someone's screen, checked against the saved one it belongs to. */
function candidateFrom(
  context: Context,
  data: Dataset,
  body: Pick<TimetableCheckRequest, 'timetableId' | 'templateId' | 'entries'>,
) {
  const row = find(context, data, body.timetableId);
  if (!row || !['draft', 'reviewed'].includes(row.status)) return missing();
  if (!templateFits(templateBy(data, body.templateId), sectionBy(data, row.sectionId)!)) {
    return fieldsProblem({ templateId: 'required' });
  }
  const entries = entriesFrom(data, body.entries, row.entries);
  if (!entries) return badEntries();
  return { ...row, templateId: body.templateId, entries };
}

const publishing = [
  http.post(url('/timetables/:timetableId/review'), async (info) => {
    const context = await open(info, 'timetables.publish', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<TimetableReview>(info.request);
    return context.change((data) => {
      const row = find(context, data, info.params.timetableId);
      if (!row) return missing();
      const section = sectionBy(data, row.sectionId)!;
      if (!reachesCourse(context.session, 'timetables.publish', section)) return outOfScope();
      if (yearClosed(data, section.yearId)) return locked();
      if (row.version !== body.version) return stale();
      const reason = reasonOf(body.reason);
      if (body.step === 'return') {
        if (row.status !== 'reviewed' && row.status !== 'draft') {
          return problem(409, 'conflict', 'It is not waiting for a decision');
        }
        if (!reason) return reasonNeeded();
        const before = row.status;
        row.status = 'draft';
        note(context, row, 'returned', reason);
        data.notifications.unshift({
          id: nextId(data, 'ntf'),
          kind: 'timetable',
          title: {
            en: `A routine came back for correction: ${timetableName(data, row).en}`,
            bn: `সংশোধনের জন্য রুটিন ফেরত এসেছে: ${timetableName(data, row).bn}`,
          },
          at: clock.now,
          target: 'timetables',
          to: { userId: row.changedById },
        });
        audit(data, context.session, {
          action: 'rejected',
          resource: 'timetable',
          resourceId: row.id,
          resourceName: timetableName(data, row),
          changes: [{ field: 'status', before: plain(before), after: plain('draft') }],
          reason,
        });
        return HttpResponse.json(timetableView(data, context.session, row));
      }
      if (body.step !== 'approve') return fieldsProblem({ step: 'unknown' });
      if (row.status !== 'draft') return problem(409, 'conflict', 'It is not a draft any more');
      if (data.scheduling.separateReviewer && row.changedById === context.session.user.id) {
        return problem(409, 'conflict', 'Someone else has to review it', {
          reviewer: 'same_person',
        });
      }
      const window = windowOf(data, row.sectionId, today());
      const blocking = countOf(findConflicts(data, row, { window }), 'blocking');
      if (blocking > 0) return clashes(blocking);
      row.status = 'reviewed';
      note(context, row, 'reviewed', reason);
      audit(data, context.session, {
        action: 'verified',
        resource: 'timetable',
        resourceId: row.id,
        resourceName: timetableName(data, row),
        changes: [{ field: 'status', before: plain('draft'), after: plain('reviewed') }],
        reason,
      });
      return HttpResponse.json(timetableView(data, context.session, row));
    });
  }),

  http.post(url('/timetables/publications'), async (info) => {
    const context = await open(info, 'timetables.publish', scoped);
    if (context instanceof Response) return context;
    const body = await publicationFrom(info.request);
    if (body instanceof Response) return body;
    const { items, effectiveFrom: from } = body;
    // Everything is checked before anything is changed. One refusal leaves all of it as it was.
    return context.change((data) => {
      const rows: TimetableRow[] = [];
      for (const item of items) {
        const row = find(context, data, item.id);
        if (!row) return missing();
        const section = sectionBy(data, row.sectionId)!;
        if (!reachesCourse(context.session, 'timetables.publish', section)) return outOfScope();
        if (yearClosed(data, section.yearId)) return locked();
        if (row.version !== item.version) return stale();
        if (rows.some((other) => other.sectionId === row.sectionId)) {
          return problem(409, 'conflict', 'One routine for each section', { items: 'duplicate' });
        }
        const ready = data.scheduling.requireReview ? ['reviewed'] : ['draft', 'reviewed'];
        if (!ready.includes(row.status)) {
          return problem(409, 'conflict', 'It has to be reviewed first', {
            status: 'not_reviewed',
          });
        }
        rows.push(row);
      }
      if (from < today()) return fieldsProblem({ effectiveFrom: 'past' });
      for (const row of rows) {
        const year = data.years.find((item) => item.id === sectionBy(data, row.sectionId)!.yearId)!;
        if (from < year.startsOn || from > year.endsOn) {
          return fieldsProblem({ effectiveFrom: 'outside' });
        }
        // Lessons that have already been taught today stay as they were.
        const runs = data.timetables.some(
          (item) => item.sectionId === row.sectionId && stateOf(data, item) === 'running',
        );
        if (runs && from === today()) return fieldsProblem({ effectiveFrom: 'running_today' });
      }
      const blocking = rows.reduce((sum, row) => {
        const window = windowOf(data, row.sectionId, today(), from);
        return sum + countOf(findConflicts(data, row, { window, together: rows }), 'blocking');
      }, 0);
      if (blocking > 0) return clashes(blocking);

      const reason = reasonOf(body.note);
      const replaced: TimetableRow[] = [];
      for (const row of rows) {
        endCovers(data, context.session, endedCovers(data, row, from));
        for (const old of data.timetables) {
          if (old.sectionId !== row.sectionId || old.status !== 'published') continue;
          if (spanOf(data, old).to < from) continue;
          old.effectiveTo = addDays(from, -1);
          note(context, old, 'replaced');
          replaced.push(old);
        }
        row.status = 'published';
        row.effectiveFrom = from;
        row.effectiveTo = null;
        note(context, row, 'published', reason);
        const name = timetableName(data, row);
        audit(data, context.session, {
          action: 'published',
          resource: 'timetable',
          resourceId: row.id,
          resourceName: name,
          changes: [
            { field: 'effectiveFrom', before: null, after: plain(from) },
            { field: 'revision', before: null, after: plain(String(row.revision)) },
          ],
          reason,
        });
        record(data, context.session, 'administration', {
          en: `published the routine of ${name.en}`,
          bn: `${name.bn}-এর রুটিন প্রকাশ করেছেন`,
        });
      }
      tellTeachers(data, [...rows, ...replaced], from);
      return HttpResponse.json(rows.map((row) => timetableSummary(data, context.session, row)));
    });
  }),

  http.post(url('/timetables/:timetableId/withdrawal'), async (info) => {
    const context = await open(info, 'timetables.publish', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<TimetableWithdrawal>(info.request);
    return context.change((data) => {
      const row = find(context, data, info.params.timetableId);
      if (!row) return missing();
      const section = sectionBy(data, row.sectionId)!;
      if (!reachesCourse(context.session, 'timetables.publish', section)) return outOfScope();
      if (yearClosed(data, section.yearId)) return locked();
      if (row.version !== body.version) return stale();
      if (stateOf(data, row) !== 'upcoming') {
        return problem(409, 'conflict', 'It has already started', { status: 'started' });
      }
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      const from = row.effectiveFrom!;
      const others = data.timetables.filter(
        (item) =>
          item.id !== row.id && item.sectionId === row.sectionId && item.status === 'published',
      );
      const before = others.find((item) => item.effectiveTo === addDays(from, -1));
      // A version planned after this one keeps its first day. The time up to it is free again.
      const next = others
        .map((item) => spanOf(data, item).from)
        .filter((day) => day > from)
        .sort()[0];
      const until = next ? addDays(next, -1) : null;
      const window = {
        from,
        to: until ?? data.years.find((item) => item.id === section.yearId)!.endsOn,
      };
      if (before) {
        // The time it gave up may have been taken since. Then it cannot simply go on.
        const taken = findConflicts(data, before, { window }).filter((item) =>
          ['teacher_overlap', 'room_overlap', 'cover_overlap'].includes(item.code),
        );
        if (taken.length > 0) return clashes(taken.length);
      }
      row.status = 'withdrawn';
      note(context, row, 'withdrawn', reason);
      if (before) {
        before.effectiveTo = until;
        note(context, before, 'continued');
      }
      endCovers(
        data,
        context.session,
        before
          ? endedCovers(data, before, window.from, window.to)
          : data.covers.filter(
              (item) =>
                item.status === 'assigned' &&
                item.sectionId === row.sectionId &&
                item.date >= window.from &&
                item.date <= window.to,
            ),
      );
      audit(data, context.session, {
        action: 'revoked',
        resource: 'timetable',
        resourceId: row.id,
        resourceName: timetableName(data, row),
        changes: [{ field: 'status', before: plain('published'), after: plain('withdrawn') }],
        reason,
      });
      tellTeachers(data, before ? [row, before] : [row], from);
      return HttpResponse.json(timetableView(data, context.session, row));
    });
  }),
];

// The fixed addresses come first, so that "check" is never taken for the ID of a routine.
export const timetableHandlers = [...drafting, ...publishing, ...reading];
