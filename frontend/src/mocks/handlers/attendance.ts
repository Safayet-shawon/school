import { http, HttpResponse } from 'msw';
import type {
  AttendanceCorrectionDecision,
  AttendanceCorrectionInput,
  AttendanceDraft,
  AttendanceEntryInput,
  AttendanceSubmission,
  AttendanceValue,
  Session,
} from '@/api/types';
import { isCalendarDay } from '@/shared/calendar-day';
import { addDays, daysBetween } from '@/shared/school-time';
import { clock } from '../clock';
import {
  dailyAttendance,
  reachesSectionRecords,
  studentAttendance,
  summaryOf,
} from '../data/attendance-reports';
import { audit } from '../data/audit';
import { plain } from '../data/names';
import {
  attendancePolicyOn,
  auditChange,
  blockOf,
  correctionView,
  countsOf,
  decisionRefusal,
  factsOn,
  findFacts,
  isOverdue,
  isRequired,
  lessonOf,
  policyOf,
  reachesLesson,
  reasonRequired,
  registerName,
  registerSummary,
  registerView,
  requestRefusal,
  rosterOn,
  sameValue,
  stateOfRegister,
  tellOfAbsences,
  tellOfCorrections,
  valueOf,
  type LessonFacts,
} from '../data/registers';
import { reachesCourse, sectionBy, sectionRef } from '../data/schedule';
import type {
  AttendanceCorrectionRow,
  Dataset,
  NotificationRecord,
  RegisterEntryRow,
  RegisterRow,
} from '../data/types';
import {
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
} from '../http';
import type { Fields } from '../rules/academics';
import { entryProblems } from '../rules/attendance';
import { bodyAs } from '../rules/shape';
import { teachingShapes as shapes } from '../rules/teaching-shapes';

const scoped = { everywhere: false };
const mostDays = 62;

/** Filters of a list. One that means nothing is refused, not passed over. */
function filtersOf(
  request: Request,
  { choices = {}, flags = [] }: { choices?: Record<string, readonly string[]>; flags?: string[] },
): Fields {
  const params = queryOf(request);
  const fields: Fields = {};
  for (const [key, values] of Object.entries({
    ...choices,
    ...Object.fromEntries(flags.map((flag) => [flag, ['true', 'false']])),
  })) {
    const value = params.get(key);
    if (value !== null && !values.includes(value)) fields[key] = 'malformed';
  }
  for (const key of ['page', 'pageSize']) {
    const value = params.get(key);
    if (value !== null && !/^[1-9]\d{0,5}$/.test(value)) fields[key] = 'number';
  }
  return fields;
}

function rangeOf(request: Request) {
  const params = queryOf(request);
  const [from, to] = [params.get('from'), params.get('to')];
  if (!isCalendarDay(from)) return fieldsProblem({ from: from ? 'malformed' : 'required' });
  if (!isCalendarDay(to)) return fieldsProblem({ to: to ? 'malformed' : 'required' });
  if (to < from || to > addDays(from, mostDays - 1)) return fieldsProblem({ to: 'range' });
  return { from, to };
}

const isOn = (request: Request, key: string) => queryOf(request).get(key) === 'true';

/** Finds a register for someone who may see it. To anyone else it does not exist. */
function seen(data: Dataset, session: Session, id: unknown) {
  const facts = findFacts(data, String(id));
  return facts && reachesLesson(data, session, 'attendance.view', facts) ? facts : undefined;
}

const refused = (reason: string) =>
  problem(
    409,
    reason === 'submitted' || reason === 'year_closed' ? 'record_locked' : 'conflict',
    'This register cannot be changed now',
    { session: reason },
  );

/** Only what was really said is kept, in the order of the rolls. */
function rowsFrom(
  data: Dataset,
  facts: LessonFacts,
  entries: readonly AttendanceEntryInput[],
): RegisterEntryRow[] {
  const sent = new Map(entries.map((entry) => [entry.studentId, entry]));
  return rosterOn(data, facts.sectionId, facts.date).map(({ id, studentId, roll }) => {
    const entry = sent.get(studentId);
    const note = entry?.note.trim();
    return {
      studentId,
      enrollmentId: id,
      roll,
      status: entry?.status ?? 'unmarked',
      ...(entry?.minutesLate ? { minutesLate: entry.minutesLate } : {}),
      ...(entry?.leftAt ? { leftAt: entry.leftAt } : {}),
      ...(note ? { note } : {}),
    };
  });
}

function started(data: Dataset, session: Session, facts: LessonFacts): RegisterRow {
  if (facts.row) return facts.row;
  const row: RegisterRow = {
    ...lessonOf(facts),
    version: 0,
    state: 'draft',
    policyRevision: attendancePolicyOn(data, facts.date).revision,
    entries: [],
    savedById: session.user.id,
    savedAt: clock.now,
    submittedById: null,
    submittedAt: null,
    submissionKey: null,
    submissionPrint: null,
    events: [{ kind: 'started', at: clock.now, byId: session.user.id, reason: '', changes: [] }],
  };
  data.registers.push(row);
  return row;
}

/**
 * A submission in one fixed form: every line that was sent, in the order of the students. Two
 * are equal only when they say the same, so a line sent twice or left out makes another one.
 */
const printOf = ({ version, entries }: AttendanceSubmission) =>
  JSON.stringify([
    version,
    ...entries
      .map(({ studentId, status, minutesLate, leftAt, note }) =>
        JSON.stringify([studentId, status, minutesLate, leftAt, note.trim()]),
      )
      .sort(),
  ]);

const checked = (
  data: Dataset,
  facts: LessonFacts,
  entries: readonly AttendanceEntryInput[],
  roster: readonly string[],
  complete: boolean,
) =>
  entryProblems(entries, {
    roster: new Set(roster),
    rules: policyOf(data, facts).attendance!,
    startsAt: facts.startsAt,
    until: data.shifts.find((row) => row.id === facts.shiftId)!.endsAt,
    complete,
  });

const rosterIds = (data: Dataset, facts: LessonFacts) =>
  rosterOn(data, facts.sectionId, facts.date).map((row) => row.studentId);

const taking = [
  http.get(url('/attendance/sessions'), async (info) => {
    const context = await open(info, 'attendance.view', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(info.request, {
      choices: { state: ['scheduled', 'draft', 'submitted'] },
      flags: ['pending', 'mine', 'optional'],
    });
    if (Object.keys(wrong).length > 0) return fieldsProblem(wrong);
    const range = rangeOf(info.request);
    if (range instanceof Response) return range;
    const data = context.read();
    const params = queryOf(info.request);
    const wanted = (key: string, value: string) => !params.get(key) || params.get(key) === value;
    const rows = daysBetween(range.from, range.to)
      .flatMap((day) => factsOn(data, day))
      .filter(
        (facts) =>
          wanted('sectionId', facts.sectionId) &&
          wanted('subjectId', facts.subjectId) &&
          wanted('state', stateOfRegister(facts)) &&
          (facts.row ||
            isRequired(facts, policyOf(data, facts).attendance!) ||
            (isOn(info.request, 'optional') && !facts.paused && !facts.duplicate)) &&
          (!isOn(info.request, 'pending') || isOverdue(data, facts)) &&
          (!isOn(info.request, 'mine') || facts.teacherId === context.session.user.id) &&
          reachesLesson(data, context.session, 'attendance.view', facts),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || a.startsAt.localeCompare(b.startsAt));
    const page = paginate(context.empty ? [] : rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((facts) => registerSummary(data, context.session, facts)),
    });
  }),

  http.get(url('/attendance/sessions/:sessionId'), async (info) => {
    const context = await open(info, 'attendance.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const facts = seen(data, context.session, info.params.sessionId);
    if (!facts) return missing();
    const view = registerView(data, context.session, facts);
    return HttpResponse.json(context.empty ? { ...view, entries: [], history: [] } : view);
  }),

  http.put(url('/attendance/sessions/:sessionId'), async (info) => {
    const context = await open(info, 'attendance.record', scoped);
    if (context instanceof Response) return context;
    const body = await bodyAs<AttendanceDraft>(info.request, shapes.draft);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const facts = seen(data, session, info.params.sessionId);
      if (!facts) return missing();
      if (!reachesLesson(data, session, 'attendance.record', facts)) return outOfScope();
      if (facts.row?.state === 'submitted') return refused('submitted');
      const block = blockOf(data, session, facts);
      if (block) return refused(block);
      if ((facts.row?.version ?? 0) !== body.version) return stale();
      const fields = checked(data, facts, body.entries, rosterIds(data, facts), false);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const row = started(data, session, facts);
      row.entries = rowsFrom(data, facts, body.entries);
      row.version += 1;
      row.savedById = session.user.id;
      row.savedAt = clock.now;
      return HttpResponse.json(registerView(data, session, findFacts(data, row.id)!));
    });
  }),

  http.post(url('/attendance/sessions/:sessionId/submission'), async (info) => {
    const context = await open(info, 'attendance.submit', scoped);
    if (context instanceof Response) return context;
    const body = await bodyAs<AttendanceSubmission>(info.request, shapes.submission);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const facts = seen(data, session, info.params.sessionId);
      if (!facts) return missing();
      if (!reachesLesson(data, session, 'attendance.submit', facts)) return outOfScope();
      if (facts.row?.state === 'submitted') {
        // The answer to the first try got lost on the way. The same work is not done again.
        // It is compared with what was sent then, not with the marks of today, which a
        // correction may have changed. Anything else with the same key is other work.
        const { row } = facts;
        const again =
          row.submissionKey === body.submissionKey &&
          row.submittedById === session.user.id &&
          row.submissionPrint === printOf(body);
        return again ? HttpResponse.json(registerView(data, session, facts)) : refused('submitted');
      }
      const block = blockOf(data, session, facts);
      if (block) return refused(block);
      if ((facts.row?.version ?? 0) !== body.version) return stale();
      const roster = rosterIds(data, facts);
      if (roster.length === 0) return refused('no_students');
      const fields = checked(data, facts, body.entries, roster, true);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      const row = started(data, session, facts);
      // From here on the register says who took it, whatever the routine says later.
      const { teacherId, substitute, regularTeacherId } = facts;
      Object.assign(row, { teacherId, substitute, regularTeacherId });
      row.entries = rowsFrom(data, facts, body.entries);
      row.state = 'submitted';
      row.version += 1;
      row.savedById = session.user.id;
      row.savedAt = clock.now;
      row.submittedById = session.user.id;
      row.submittedAt = clock.now;
      row.submissionKey = body.submissionKey;
      row.submissionPrint = printOf(body);
      row.events.push({
        kind: 'submitted',
        at: clock.now,
        byId: session.user.id,
        reason: '',
        changes: [],
      });
      const counts = countsOf(row.entries);
      audit(data, session, {
        action: 'submitted',
        resource: 'attendance_session',
        resourceId: row.id,
        resourceName: registerName(data, row),
        changes: (['present', 'absent', 'late', 'excused'] as const).map((field) => ({
          field,
          before: null,
          after: plain(String(counts[field])),
        })),
      });
      const now = findFacts(data, row.id)!;
      tellOfAbsences(
        data,
        now,
        row.entries.filter((entry) => entry.status === 'absent').map((entry) => entry.studentId),
      );
      return HttpResponse.json(registerView(data, session, now));
    });
  }),
];

const tell = (data: Dataset, to: NotificationRecord['to'], title: { en: string; bn: string }) =>
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'attendance',
    title,
    at: clock.now,
    target: 'corrections',
    to,
  });

/** Those who asked, those who may decide, and whoever may read the register itself. */
function seesCorrection(data: Dataset, session: Session, row: AttendanceCorrectionRow) {
  const register = findFacts(data, row.registerId);
  return (
    register !== undefined &&
    (row.requestedById === session.user.id ||
      reachesCourse(
        session,
        'attendance_corrections.decide',
        sectionBy(data, register.sectionId),
        register.subjectId,
      ) ||
      reachesLesson(data, session, 'attendance.view', register))
  );
}

const corrections = [
  http.post(url('/attendance/sessions/:sessionId/corrections'), async (info) => {
    const context = await open(info, 'attendance_corrections.request', scoped);
    if (context instanceof Response) return context;
    const body = await bodyAs<AttendanceCorrectionInput>(info.request, shapes.correction);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const facts = seen(data, session, info.params.sessionId);
      if (!facts) return missing();
      if (!reachesLesson(data, session, 'attendance_corrections.request', facts)) {
        return outOfScope();
      }
      const { row } = facts;
      if (row?.state !== 'submitted') return refused('not_submitted');
      if (row.version !== body.version) return stale();
      const refusal = requestRefusal(data, session, facts);
      if (refusal === 'role') {
        return problem(403, 'forbidden', 'Not in the correction policy', { session: 'role' });
      }
      if (refusal) return refused(refusal);
      const reason = reasonOf(body.reason);
      if (!reason && reasonRequired(data)) return reasonNeeded();
      if (body.entries.length === 0) return fieldsProblem({ entries: 'required' });

      const before = new Map(row.entries.map((entry) => [entry.studentId, valueOf(entry)]));
      const fields = checked(data, facts, body.entries, [...before.keys()], false);
      const changes = body.entries.map(({ studentId, ...value }, index) => {
        const after: AttendanceValue = { ...value, note: value.note.trim() };
        const at = `entries.${index}`;
        if (after.status === 'unmarked') fields[`${at}.status`] = 'unmarked';
        const old = before.get(studentId);
        if (old && sameValue(old, after)) fields[`${at}.status`] ??= 'same';
        return { studentId, before: old!, after };
      });
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      const correction: AttendanceCorrectionRow = {
        id: nextId(data, 'cor'),
        version: 1,
        status: 'requested',
        registerId: row.id,
        reason,
        changes,
        requestedById: session.user.id,
        requestedAt: clock.now,
        decidedById: null,
        decidedAt: null,
        note: '',
      };
      data.corrections.unshift(correction);
      audit(data, session, {
        action: 'submitted',
        resource: 'attendance_correction',
        resourceId: correction.id,
        resourceName: registerName(data, facts),
        changes: changes.map((change) => auditChange(data, change)),
        reason,
      });
      const section = sectionBy(data, facts.sectionId)!;
      const { name } = sectionRef(data, section.id);
      tell(
        data,
        { permission: 'attendance_corrections.decide', within: section },
        {
          en: `A correction to the attendance of ${name.en} on ${facts.date} needs a decision`,
          bn: `${facts.date} তারিখের ${name.bn}-এর হাজিরা সংশোধনে সিদ্ধান্ত দরকার`,
        },
      );
      return HttpResponse.json(correctionView(data, session, correction), { status: 201 });
    });
  }),

  http.get(url('/attendance/corrections'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const holds = (['attendance.view', 'attendance_corrections.decide'] as const).some(
      (permission) =>
        context.session.membership!.grants.some((grant) => grant.permission === permission),
    );
    if (!holds) return problem(403, 'forbidden', 'Requires attendance.view');
    const wrong = filtersOf(info.request, {
      choices: { status: ['requested', 'approved', 'rejected'] },
      flags: ['own'],
    });
    if (Object.keys(wrong).length > 0) return fieldsProblem(wrong);
    const data = context.read();
    const params = queryOf(info.request);
    const register = (row: AttendanceCorrectionRow) =>
      data.registers.find((item) => item.id === row.registerId)!;
    const rows = data.corrections
      .filter(
        (row) =>
          (!params.get('status') || row.status === params.get('status')) &&
          (!params.get('sectionId') || register(row).sectionId === params.get('sectionId')) &&
          (!isOn(info.request, 'own') || row.requestedById === context.session.user.id) &&
          seesCorrection(data, context.session, row),
      )
      // What waits for a decision comes first, the oldest on top. The rest is newest first.
      .sort(
        (a, b) =>
          Number(b.status === 'requested') - Number(a.status === 'requested') ||
          (a.status === 'requested'
            ? a.requestedAt.localeCompare(b.requestedAt)
            : b.requestedAt.localeCompare(a.requestedAt)),
      );
    const page = paginate(context.empty ? [] : rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => correctionView(data, context.session, row)),
    });
  }),

  http.post(url('/attendance/corrections/:correctionId/decision'), async (info) => {
    const context = await open(info, 'attendance_corrections.decide', scoped);
    if (context instanceof Response) return context;
    const body = await bodyAs<AttendanceCorrectionDecision>(info.request, shapes.decision);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const row = data.corrections.find((item) => item.id === info.params.correctionId);
      if (!row || !seesCorrection(data, session, row)) return missing();
      const refusal = decisionRefusal(data, session, row);
      if (refusal === 'year_closed') return refused('year_closed');
      if (refusal) return problem(403, 'forbidden', 'Not for you to decide', { decision: refusal });
      if (row.status !== 'requested') {
        return problem(409, 'conflict', 'Already decided', { decision: 'already_decided' });
      }
      if (row.version !== body.version) return stale();
      const note = reasonOf(body.note);
      if (body.decision === 'rejected' && !note) return fieldsProblem({ note: 'required' });

      const register = data.registers.find((item) => item.id === row.registerId)!;
      if (body.decision === 'approved') {
        const current = new Map(register.entries.map((entry) => [entry.studentId, entry]));
        // The request says what it changes. If that is no longer so, nothing at all is applied.
        const moved = row.changes.some(
          ({ studentId, before }) => !sameValue(valueOf(current.get(studentId) ?? {}), before),
        );
        if (moved) return stale();
        for (const { studentId, after } of row.changes) {
          const entry = current.get(studentId)!;
          const { enrollmentId, roll } = entry;
          const index = register.entries.indexOf(entry);
          register.entries[index] = {
            studentId,
            enrollmentId,
            roll,
            status: after.status,
            ...(after.minutesLate ? { minutesLate: after.minutesLate } : {}),
            ...(after.leftAt ? { leftAt: after.leftAt } : {}),
            ...(after.note ? { note: after.note } : {}),
          };
        }
        register.version += 1;
        register.events.push({
          kind: 'corrected',
          at: clock.now,
          byId: session.user.id,
          reason: row.reason,
          changes: row.changes,
        });
      }
      row.status = body.decision;
      row.version += 1;
      row.decidedById = session.user.id;
      row.decidedAt = clock.now;
      row.note = note;

      const facts = findFacts(data, register.id)!;
      const name = registerName(data, facts);
      const approved = body.decision === 'approved';
      audit(data, session, {
        action: approved ? 'decided' : 'rejected',
        resource: 'attendance_correction',
        resourceId: row.id,
        resourceName: name,
        changes: [
          { field: 'status', before: plain('requested'), after: plain(row.status) },
          ...(approved ? row.changes.map((change) => auditChange(data, change)) : []),
        ],
        reason: note || row.reason,
      });
      if (approved) {
        const { changes } = row;
        const by = (test: (change: (typeof changes)[number]) => boolean) =>
          changes.filter(test).map((change) => change.studentId);
        tellOfAbsences(
          data,
          facts,
          by(({ before, after }) => before.status !== 'absent' && after.status === 'absent'),
        );
        tellOfCorrections(
          data,
          facts,
          by(({ before, after }) => before.status === 'absent' && after.status !== 'absent'),
        );
      }
      tell(
        data,
        { userId: row.requestedById },
        approved
          ? {
              en: `Your attendance correction was approved: ${name.en}`,
              bn: `আপনার হাজিরা সংশোধন অনুমোদিত হয়েছে: ${name.bn}`,
            }
          : {
              en: `Your attendance correction was refused: ${name.en}`,
              bn: `আপনার হাজিরা সংশোধন নাকচ হয়েছে: ${name.bn}`,
            },
      );
      return HttpResponse.json(correctionView(data, session, row));
    });
  }),
];

const reports = [
  http.get(url('/attendance/daily'), async (info) => {
    const context = await open(info, 'attendance.report', scoped);
    if (context instanceof Response) return context;
    const day = queryOf(info.request).get('date');
    if (!isCalendarDay(day)) return fieldsProblem({ date: day ? 'malformed' : 'required' });
    const report = dailyAttendance(context.read(), context.session, day);
    return HttpResponse.json(
      context.empty
        ? {
            ...report,
            sections: [],
            submitted: 0,
            expected: 0,
            tally: {
              counted: 0,
              attended: 0,
              present: 0,
              late: 0,
              absent: 0,
              excused: 0,
              percent: null,
            },
          }
        : report,
    );
  }),

  http.get(url('/attendance/summary'), async (info) => {
    const context = await open(info, 'attendance.view', scoped);
    if (context instanceof Response) return context;
    const range = rangeOf(info.request);
    if (range instanceof Response) return range;
    const data = context.read();
    const params = queryOf(info.request);
    const [sectionId, subjectId] = [params.get('sectionId'), params.get('subjectId') || null];
    if (!sectionId) return fieldsProblem({ sectionId: 'required' });
    if (!reachesSectionRecords(data, context.session, sectionId, subjectId)) return missing();
    return HttpResponse.json(summaryOf(data, { sectionId, subjectId, ...range }));
  }),

  http.get(url('/attendance/students/:studentId'), async (info) => {
    const context = await open(info, 'attendance.view', scoped);
    if (context instanceof Response) return context;
    const range = rangeOf(info.request);
    if (range instanceof Response) return range;
    const data = context.read();
    const params = queryOf(info.request);
    const [sectionId, subjectId] = [params.get('sectionId'), params.get('subjectId') || null];
    if (!sectionId) return fieldsProblem({ sectionId: 'required' });
    if (!reachesSectionRecords(data, context.session, sectionId, subjectId)) return missing();
    const found = studentAttendance(
      data,
      context.session,
      { sectionId, subjectId, ...range },
      String(info.params.studentId),
    );
    return found ? HttpResponse.json(found) : missing();
  }),
];

export const attendanceHandlers = [...taking, ...corrections, ...reports];
