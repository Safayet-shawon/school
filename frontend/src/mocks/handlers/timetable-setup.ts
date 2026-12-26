import { http, HttpResponse } from 'msw';
import type {
  Availability,
  AvailabilityInput,
  PeriodTemplateInput,
  PeriodTemplateUpdate,
  SchedulingSettingsInput,
  SchedulingSettingsUpdate,
  Session,
  StatusChange,
  WeeklyNeed,
  WeeklyNeedUpdate,
} from '@/api/types';
import { canEverywhere, scopesOf } from '@/platform/access/permissions';
import { coversScope, reachesSection } from '@/platform/access/scopes';
import { isTime, timesOverlap } from '@/shared/school-time';
import { audit, changesBetween } from '../data/audit';
import { yearClosed } from '../data/links';
import { mappingName, plain } from '../data/names';
import { reachesCourse, sectionRef, stateOf, subjectRef } from '../data/schedule';
import { classRef } from '../data/students';
import { templateView } from '../data/timetables';
import type { AvailabilityRow, Dataset, PeriodTemplateRow } from '../data/types';
import {
  bodyOf,
  fieldsProblem,
  missing,
  nextId,
  open,
  outOfScope,
  problem,
  queryOf,
  reasonOf,
  stale,
  url,
} from '../http';
import { isTeacher, sectionsOf } from '../rules/academics';
import { checkTemplate, coursesOf } from '../rules/scheduling';

const locked = () => problem(409, 'record_locked', 'It is part of the history now');
const inUse = (count: number) => problem(409, 'in_use', 'Used elsewhere', { count: String(count) });

const name = (value: PeriodTemplateInput['name'] | undefined) => ({
  en: String(value?.en ?? '').trim(),
  bn: String(value?.bn ?? '').trim(),
});

/** Takes only what belongs in a template, whatever else was sent. */
const cleanTemplate = (input: PeriodTemplateInput): PeriodTemplateInput => ({
  name: name(input.name),
  yearId: input.yearId,
  shiftId: input.shiftId,
  campusId: input.campusId ?? null,
  days: (input.days ?? []).slice(0, 7).map((day) => ({
    weekdays: [...new Set(day.weekdays ?? [])].sort(),
    periods: (day.periods ?? []).slice(0, 30).map((period) => ({
      id: String(period.id ?? ''),
      kind: period.kind,
      number: period.kind === 'lesson' ? period.number : null,
      name: name(period.name),
      startsAt: period.startsAt,
      endsAt: period.endsAt,
    })),
  })),
});

/** Checked in the order they were sent, so a problem names the right line. Kept by the clock. */
const inOrder = (days: PeriodTemplateInput['days']) =>
  days.map((day) => ({
    ...day,
    periods: day.periods.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt)),
  }));

const templates = [
  http.get(url('/period-templates'), async (info) => {
    const context = await open(info, 'timetables.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const yearId = queryOf(info.request).get('yearId');
    const rows = data.periodTemplates.filter((row) => !yearId || row.yearId === yearId);
    return HttpResponse.json(
      context.empty ? [] : rows.map((row) => templateView(data, context.session, row)),
    );
  }),

  http.post(url('/period-templates'), async (info) => {
    const context = await open(info, 'timetables.manage');
    if (context instanceof Response) return context;
    const input = cleanTemplate(await bodyOf<PeriodTemplateInput>(info.request));
    return context.change((data) => {
      const fields = checkTemplate(data, input, null);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const row: PeriodTemplateRow = {
        id: nextId(data, 'prd'),
        version: 1,
        status: 'active',
        ...input,
        days: inOrder(input.days),
      };
      data.periodTemplates.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'period_template',
        resourceId: row.id,
        resourceName: row.name,
      });
      return HttpResponse.json(templateView(data, context.session, row), { status: 201 });
    });
  }),

  http.put(url('/period-templates/:templateId'), async (info) => {
    const context = await open(info, 'timetables.manage');
    if (context instanceof Response) return context;
    const body = await bodyOf<PeriodTemplateUpdate>(info.request);
    const input = cleanTemplate(body);
    return context.change((data) => {
      const row = data.periodTemplates.find((item) => item.id === info.params.templateId);
      if (!row) return missing();
      if (row.version !== body.version) return stale();
      if (yearClosed(data, row.yearId)) return locked();
      if (row.status === 'archived') return problem(409, 'conflict', 'Restore it first');
      const published = data.timetables.filter(
        (item) => item.templateId === row.id && item.status === 'published',
      );
      if (published.length > 0) return inUse(published.length);
      const fields = checkTemplate(data, input, row.id);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const days = inOrder(input.days);
      const changes = changesBetween(data, row, { ...input, days: undefined });
      const times = JSON.stringify(row.days) !== JSON.stringify(days);
      if (changes.length > 0 || times) {
        Object.assign(row, input, { days });
        row.version += 1;
        audit(data, context.session, {
          action: 'updated',
          resource: 'period_template',
          resourceId: row.id,
          resourceName: row.name,
          changes: changes.filter((item) => item.field !== 'days'),
        });
      }
      return HttpResponse.json(templateView(data, context.session, row));
    });
  }),

  http.post(url('/period-templates/:templateId/status'), async (info) => {
    const context = await open(info, 'timetables.manage');
    if (context instanceof Response) return context;
    const { status, version } = await bodyOf<StatusChange>(info.request);
    return context.change((data) => {
      const row = data.periodTemplates.find((item) => item.id === info.params.templateId);
      if (!row) return missing();
      if (row.version !== version) return stale();
      if (yearClosed(data, row.yearId)) return locked();
      if ((status !== 'active' && status !== 'archived') || row.status === status) {
        return problem(409, 'conflict', `Cannot go from ${row.status} to ${status}`);
      }
      const using = data.timetables.filter(
        (item) =>
          item.templateId === row.id && !['past', 'withdrawn'].includes(stateOf(data, item)),
      );
      if (status === 'archived' && using.length > 0) return inUse(using.length);
      if (status === 'active') {
        const fields = checkTemplate(data, row, row.id);
        if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      }
      const before = row.status;
      row.status = status;
      row.version += 1;
      audit(data, context.session, {
        action: status === 'archived' ? 'archived' : 'restored',
        resource: 'period_template',
        resourceId: row.id,
        resourceName: row.name,
        changes: [{ field: 'status', before: plain(before), after: plain(status) }],
      });
      return HttpResponse.json(templateView(data, context.session, row));
    });
  }),
];

const limits = {
  maxLessonsPerDay: 12,
  maxLessonsInRow: 12,
  maxLessonsPerWeek: 60,
} as const;

const settings = [
  http.get(url('/scheduling-settings'), async (info) => {
    const context = await open(info, 'timetables.view', { everywhere: false });
    if (context instanceof Response) return context;
    return HttpResponse.json(context.read().scheduling);
  }),

  http.put(url('/scheduling-settings'), async (info) => {
    const context = await open(info, 'timetables.manage');
    if (context instanceof Response) return context;
    const body = await bodyOf<SchedulingSettingsUpdate>(info.request);
    // Deciding that nobody has to review a routine is up to whoever may publish one.
    if (!canEverywhere(context.session, 'timetables.publish')) {
      const now = context.read().scheduling;
      if (
        body.requireReview !== now.requireReview ||
        body.separateReviewer !== now.separateReviewer
      ) {
        return outOfScope();
      }
    }
    const input: SchedulingSettingsInput = {
      requireReview: body.requireReview === true,
      separateReviewer: body.separateReviewer === true,
      maxLessonsPerDay: body.maxLessonsPerDay,
      maxLessonsInRow: body.maxLessonsInRow,
      maxLessonsPerWeek: body.maxLessonsPerWeek,
      examinationsPauseLessons: body.examinationsPauseLessons === true,
    };
    const fields: Record<string, string> = {};
    for (const [key, most] of Object.entries(limits)) {
      const value = input[key as keyof typeof limits];
      if (!Number.isInteger(value) || value < 1 || value > most) fields[key] = 'number';
    }
    if (Object.keys(fields).length > 0) return fieldsProblem(fields);
    return context.change((data) => {
      if (data.scheduling.version !== body.version) return stale();
      const changes = changesBetween(data, data.scheduling, input);
      data.scheduling = { ...input, version: body.version + 1, sample: false };
      audit(data, context.session, {
        action: 'updated',
        resource: 'scheduling_settings',
        resourceId: data.institution,
        resourceName: data.settings.profile.shortName,
        changes,
      });
      return HttpResponse.json(data.scheduling);
    });
  }),
];

type Mapping = Dataset['mappings'][number];

function needView(data: Dataset, session: Session, row: Mapping): WeeklyNeed {
  const need = data.weeklyNeeds.find((item) => item.mappingId === row.id);
  return {
    mappingId: row.id,
    version: need?.version ?? 0,
    yearId: row.yearId,
    class: classRef(data, row.classId),
    subject: subjectRef(data, row.subjectId),
    requiredPeriods: need?.requiredPeriods ?? 0,
    recommendedPeriods: need?.recommendedPeriods ?? null,
    mayChange: !yearClosed(data, row.yearId) && changesNeed(data, session, row),
  };
}

/** It counts for the whole class, so reaching one of its sections is not enough. */
const changesNeed = (data: Dataset, session: Session, row: Mapping) =>
  coversScope(
    scopesOf(session, 'timetables.manage'),
    { kind: 'classes', classIds: [row.classId] },
    data.sections,
  );

const seesNeed = (data: Dataset, session: Session, row: Mapping) => {
  const scopes = scopesOf(session, 'timetables.view');
  return sectionsOf(data, row).some((section) =>
    scopes.some((scope) => reachesSection(scope, section, row.subjectId)),
  );
};

const needs = [
  http.get(url('/weekly-needs'), async (info) => {
    const context = await open(info, 'timetables.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const level = (id: string) => data.classes.find((row) => row.id === id)?.level ?? 0;
    const code = (id: string) => data.subjects.find((row) => row.id === id)?.code ?? '';
    const rows = data.mappings
      .filter(
        (row) =>
          row.status === 'active' &&
          (!params.get('yearId') || row.yearId === params.get('yearId')) &&
          (!params.get('classId') || row.classId === params.get('classId')) &&
          seesNeed(data, context.session, row),
      )
      .sort(
        (a, b) =>
          level(a.classId) - level(b.classId) || code(a.subjectId).localeCompare(code(b.subjectId)),
      );
    return HttpResponse.json(
      context.empty ? [] : rows.map((row) => needView(data, context.session, row)),
    );
  }),

  http.put(url('/weekly-needs/:mappingId'), async (info) => {
    const context = await open(info, 'timetables.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<WeeklyNeedUpdate>(info.request);
    return context.change((data) => {
      const row = data.mappings.find((item) => item.id === info.params.mappingId);
      if (!row || !seesNeed(data, context.session, row)) return missing();
      if (!changesNeed(data, context.session, row)) return outOfScope();
      if (yearClosed(data, row.yearId)) return locked();
      const saved = data.weeklyNeeds.find((item) => item.mappingId === row.id);
      if ((saved?.version ?? 0) !== body.version) return stale();
      const whole = (value: number) => Number.isInteger(value) && value >= 0 && value <= 30;
      const fields: Record<string, string> = {};
      if (!whole(body.requiredPeriods)) fields.requiredPeriods = 'number';
      if (body.recommendedPeriods !== null) {
        if (!whole(body.recommendedPeriods)) fields.recommendedPeriods = 'number';
        else if (body.recommendedPeriods < body.requiredPeriods) {
          fields.recommendedPeriods = 'below_required';
        }
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const next = {
        mappingId: row.id,
        version: body.version + 1,
        requiredPeriods: body.requiredPeriods,
        recommendedPeriods: body.recommendedPeriods,
      };
      const changes = changesBetween(
        data,
        saved ?? { mappingId: row.id, requiredPeriods: 0, recommendedPeriods: null },
        next,
      );
      if (saved) Object.assign(saved, next);
      else data.weeklyNeeds.push(next);
      audit(data, context.session, {
        action: 'updated',
        resource: 'weekly_need',
        resourceId: row.id,
        resourceName: mappingName(data, row),
        changes,
      });
      return HttpResponse.json(needView(data, context.session, row));
    });
  }),
];

const availabilityName = (data: Dataset, { kind, recordId }: AvailabilityRow) =>
  kind === 'section'
    ? sectionRef(data, recordId).name
    : ((kind === 'teacher'
        ? data.people[recordId]?.name
        : data.rooms.find((row) => row.id === recordId)?.name) ?? plain('—'));

const availability = [
  http.get(url('/availability'), async (info) => {
    const context = await open(info, 'timetables.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const { session } = context;
    const kind = queryOf(info.request).get('kind');
    const all = canEverywhere(session, 'timetables.manage');
    const mine = data.sections.filter((row) => reachesCourse(session, 'timetables.manage', row));
    const known = {
      section: new Set(mine.map((row) => row.id)),
      teacher: new Set(
        mine.flatMap((row) => coursesOf(data, row.id).flatMap((course) => course.teacherIds)),
      ),
      room: new Set(
        data.rooms
          .filter((room) => mine.some((row) => row.campusId === room.campusId))
          .map((room) => room.id),
      ),
    };
    const rows = data.availability
      .filter((row) => (!kind || row.kind === kind) && (all || known[row.kind].has(row.recordId)))
      .sort((a, b) => a.weekday - b.weekday || a.startsAt.localeCompare(b.startsAt))
      // Why a teacher is away can be personal, so only the office reads it.
      .map((row): Availability => ({
        ...row,
        name: availabilityName(data, row),
        reason: all ? row.reason : null,
      }));
    return HttpResponse.json(context.empty ? [] : rows);
  }),

  http.post(url('/availability'), async (info) => {
    const context = await open(info, 'timetables.manage');
    if (context instanceof Response) return context;
    const body = await bodyOf<AvailabilityInput>(info.request);
    return context.change((data) => {
      const fields: Record<string, string> = {};
      const known =
        body.kind === 'teacher'
          ? isTeacher(data, body.recordId)
          : body.kind === 'room'
            ? data.rooms.some((row) => row.id === body.recordId && row.status === 'active')
            : body.kind === 'section' &&
              data.sections.some((row) => row.id === body.recordId && row.status === 'active');
      if (!known) fields.recordId = 'required';
      if (!Number.isInteger(body.weekday) || body.weekday < 0 || body.weekday > 6) {
        fields.weekday = 'required';
      }
      if (!isTime(body.startsAt)) fields.startsAt = 'required';
      if (!isTime(body.endsAt)) fields.endsAt = 'required';
      else if (!fields.startsAt && body.endsAt <= body.startsAt) fields.endsAt = 'time_range';
      if (body.strength !== 'blocked' && body.strength !== 'avoid') fields.strength = 'required';
      const twice = data.availability.some(
        (row) =>
          row.kind === body.kind &&
          row.recordId === body.recordId &&
          row.weekday === body.weekday &&
          timesOverlap(row, body),
      );
      if (Object.keys(fields).length === 0 && twice) fields.startsAt = 'overlap';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const { kind, recordId, weekday, startsAt, endsAt, strength } = body;
      const row: AvailabilityRow = {
        id: nextId(data, 'lim'),
        kind,
        recordId,
        weekday,
        startsAt,
        endsAt,
        strength,
        reason: reasonOf(body.reason).slice(0, 300),
      };
      data.availability.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'availability',
        resourceId: row.id,
        resourceName: availabilityName(data, row),
        changes: [{ field: 'startsAt', before: null, after: plain(`${startsAt}–${endsAt}`) }],
      });
      return HttpResponse.json({ ...row, name: availabilityName(data, row) }, { status: 201 });
    });
  }),

  http.delete(url('/availability/:availabilityId'), async (info) => {
    const context = await open(info, 'timetables.manage');
    if (context instanceof Response) return context;
    return context.change((data) => {
      const index = data.availability.findIndex((row) => row.id === info.params.availabilityId);
      const row = data.availability[index];
      if (!row) return missing();
      audit(data, context.session, {
        action: 'deleted',
        resource: 'availability',
        resourceId: row.id,
        resourceName: availabilityName(data, row),
      });
      data.availability.splice(index, 1);
      return new HttpResponse(null, { status: 204 });
    });
  }),
];

export const timetableSetupHandlers = [...templates, ...settings, ...needs, ...availability];
