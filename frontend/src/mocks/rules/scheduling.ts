import type {
  ConflictCode,
  LessonSuggestion,
  LocalizedText,
  PeriodTemplateInput,
  TemplatePeriod,
  TimetableEntry,
  Weekday,
} from '@/api/types';
import {
  addDays,
  daysBetween,
  isTime,
  timesOverlap,
  weekdayOf,
  weekdaysFrom,
} from '@/shared/school-time';
import { sectionName } from '../data/names';
import {
  coversLesson,
  dayPlan,
  lessonOver,
  periodOf,
  sectionBy,
  spanOf,
  stateOf,
  templateBy,
} from '../data/schedule';
import { seated } from '../data/students';
import type { Dataset, PeriodTemplateRow, TimetableRow } from '../data/types';
import { checkText, isTeacher, sectionsOf, type Fields } from './academics';

/** Checks a set of periods against its shift, the calendar settings and itself. */
export function checkTemplate(
  data: Dataset,
  input: PeriodTemplateInput,
  currentId: string | null,
): Fields {
  const fields: Fields = {};
  checkText(fields, 'name', input.name);
  const year = data.years.find((row) => row.id === input.yearId);
  if (!year) fields.yearId = 'required';
  else if (year.status === 'completed' || year.status === 'archived') fields.yearId = 'closed';
  const shift = data.shifts.find((row) => row.id === input.shiftId);
  if (shift?.status !== 'active') fields.shiftId = 'required';
  if (
    input.campusId !== null &&
    data.campuses.find((row) => row.id === input.campusId)?.status !== 'active'
  ) {
    fields.campusId = 'required';
  }
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (
    !fields.name &&
    data.periodTemplates.some(
      (row) =>
        row.id !== currentId &&
        row.yearId === input.yearId &&
        (same(row.name.en, input.name.en) || same(row.name.bn, input.name.bn)),
    )
  ) {
    fields.name = 'duplicate';
  }

  if (input.days.length === 0) fields.days = 'required';
  const taken = new Set<number>();
  input.days.forEach((day, dayIndex) => {
    const at = `days.${dayIndex}`;
    if (day.weekdays.length === 0) fields[`${at}.weekdays`] = 'required';
    for (const weekday of day.weekdays) {
      if (data.settings.preferences.weekend.includes(weekday)) fields[`${at}.weekdays`] = 'weekend';
      else if (taken.has(weekday)) fields[`${at}.weekdays`] = 'day_taken';
      taken.add(weekday);
    }
    if (!day.periods.some((period) => period.kind === 'lesson')) {
      fields[`${at}.periods`] = 'no_lessons';
    }
    const ids = new Set<string>();
    const numbers = new Set<number>();
    day.periods.forEach((period, index) => {
      const field = `${at}.periods.${index}`;
      checkText(fields, `${field}.name`, period.name);
      if (!period.id || ids.has(period.id)) fields[`${field}.name`] = 'duplicate';
      ids.add(period.id);
      if (period.kind === 'lesson') {
        const { number } = period;
        if (number === null || !Number.isInteger(number) || number < 1 || number > 20) {
          fields[`${field}.number`] = 'number';
        } else if (numbers.has(number)) fields[`${field}.number`] = 'duplicate';
        else numbers.add(number);
      } else if (period.number !== null) fields[`${field}.number`] = 'only_lessons';
      if (!isTime(period.startsAt)) fields[`${field}.startsAt`] = 'required';
      if (!isTime(period.endsAt)) fields[`${field}.endsAt`] = 'required';
      if (fields[`${field}.startsAt`] || fields[`${field}.endsAt`]) return;
      if (period.endsAt <= period.startsAt) fields[`${field}.endsAt`] = 'time_range';
      else if (shift && period.startsAt < shift.startsAt) {
        fields[`${field}.startsAt`] = 'outside_shift';
      } else if (shift && period.endsAt > shift.endsAt) {
        fields[`${field}.endsAt`] = 'outside_shift';
      } else if (day.periods.slice(0, index).some((other) => timesOverlap(other, period))) {
        fields[`${field}.startsAt`] = 'overlap';
      }
    });
  });
  return fields;
}

/** A template fits a section of the same year and shift, on its campus or on every campus. */
export const templateFits = (
  template: PeriodTemplateRow | undefined,
  section: { yearId: string; shiftId: string; campusId: string },
) =>
  template !== undefined &&
  template.yearId === section.yearId &&
  template.shiftId === section.shiftId &&
  (template.campusId === null || template.campusId === section.campusId);

/** The subjects a section takes, each with the teacher its subject plan names. */
export function coursesOf(data: Dataset, sectionId: string) {
  return data.mappings
    .filter(
      (row) =>
        row.status === 'active' &&
        sectionsOf(data, row).some((section) => section.id === sectionId),
    )
    .map((mapping) => {
      const need = data.weeklyNeeds.find((row) => row.mappingId === mapping.id);
      return {
        mapping,
        subjectId: mapping.subjectId,
        teacherIds: mapping.teachers
          .filter((item) => item.sectionId === sectionId)
          .map((item) => item.teacherId),
        requiredPeriods: need?.requiredPeriods ?? 0,
        recommendedPeriods: need?.recommendedPeriods ?? null,
      };
    });
}
export type Course = ReturnType<typeof coursesOf>[number];

/** What a check looks at: a saved version, or the entries on someone's screen. */
export type Candidate = Pick<
  TimetableRow,
  'id' | 'sectionId' | 'templateId' | 'entries' | 'status'
>;

export interface FoundConflict {
  code: ConflictCode;
  severity: 'blocking' | 'warning';
  entryIds: string[];
  weekday: Weekday | null;
  startsAt: string | null;
  endsAt: string | null;
  subjectId: string | null;
  person: LocalizedText | null;
  count: number | null;
  limit: number | null;
  /** The other side. The handler hides it when it lies outside the caller's part of the school. */
  other: { timetableId: string; sectionId: string; subjectId: string; draft: boolean } | null;
}

interface Taken {
  timetableId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string | null;
  roomId: string | null;
  weekday: Weekday;
  startsAt: string;
  endsAt: string;
  /** Only planned so far, so it warns and does not block. */
  draft: boolean;
}

export interface Window {
  from: string;
  to: string;
}

/**
 * From a chosen day. Without one, from the first day a new version could begin: tomorrow, the
 * first day of a year that has not begun, or the day after the last planned version begins.
 */
export function windowOf(data: Dataset, sectionId: string, today: string, from?: string): Window {
  const section = sectionBy(data, sectionId)!;
  const year = data.years.find((row) => row.id === section.yearId)!;
  const planned = data.timetables
    .filter((row) => row.sectionId === sectionId && row.status === 'published')
    .map((row) => addDays(spanOf(data, row).from, 1));
  const first = [addDays(today, 1), year.startsOn, ...planned].sort().at(-1)!;
  return { from: from ?? first, to: year.endsOn };
}

/** Whether a weekday comes at least once from the first date to the last. */
const hasWeekday = (from: string, to: string, weekday: Weekday) =>
  addDays(from, 6) <= to || daysBetween(from, to).some((day) => weekdayOf(day) === weekday);

/**
 * Every lesson of the other sections that could meet this one while both are in force.
 * Versions published together count as published, and what they replace ends the day before.
 */
export function lessonsElsewhere(
  data: Dataset,
  own: Pick<Candidate, 'id' | 'sectionId'>,
  window: Window,
  together: readonly Candidate[] = [],
): Taken[] {
  const yearId = sectionBy(data, own.sectionId)!.yearId;
  return data.timetables.flatMap((saved) => {
    if (saved.id === own.id || saved.sectionId === own.sectionId) return [];
    const mate = together.find((item) => item.id === saved.id);
    const row = mate ?? saved;
    let draft = false;
    /** The dates on which both are in force. */
    let common = window;
    if (!mate && saved.status === 'published') {
      const span = spanOf(data, saved);
      const replaced = together.some((item) => item.sectionId === saved.sectionId);
      const last = replaced ? addDays(window.from, -1) : span.to;
      common = {
        from: span.from > window.from ? span.from : window.from,
        to: [last, span.to, window.to].sort()[0]!,
      };
      if (common.to < common.from) return [];
    } else if (!mate) {
      if (saved.status === 'withdrawn' || sectionBy(data, saved.sectionId)?.yearId !== yearId) {
        return [];
      }
      draft = true;
    }
    const template = templateBy(data, row.templateId);
    return row.entries.flatMap((entry) => {
      const period = periodOf(template, entry);
      if (period?.kind !== 'lesson') return [];
      const { startsAt, endsAt } = period;
      const { weekday, subjectId, teacherId, roomId } = entry;
      if (!draft && !hasWeekday(common.from, common.to, weekday)) return [];
      return {
        timetableId: row.id,
        sectionId: row.sectionId,
        subjectId,
        teacherId,
        roomId,
        weekday,
        startsAt,
        endsAt,
        draft,
      };
    });
  });
}

const nothing = {
  entryIds: [] as string[],
  weekday: null,
  startsAt: null,
  endsAt: null,
  subjectId: null,
  person: null,
  count: null,
  limit: null,
  other: null,
};

/** Lessons follow each other without a pause when less than this many minutes lie between. */
const pauseMinutes = 10;
const gap = (a: string, b: string) =>
  Number(b.slice(0, 2)) * 60 + Number(b.slice(3)) - Number(a.slice(0, 2)) * 60 - Number(a.slice(3));

function longestRun(times: readonly { startsAt: string; endsAt: string }[]) {
  const sorted = [...times].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  let longest = 0;
  let run = 0;
  sorted.forEach((time, index) => {
    const before = sorted[index - 1];
    run = before && gap(before.endsAt, time.startsAt) < pauseMinutes ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  return longest;
}

interface Options {
  window: Window;
  /** Other versions that would be published in the same step. */
  together?: readonly Candidate[];
  /** Whether a lesson elsewhere may be counted in a figure this caller reads. */
  counts?: Counts;
}
type Counts = (sectionId: string, subjectId: string) => boolean;

/** Checks one entry against everything else. Used for a whole routine and for one suggestion. */
function entryConflicts(
  data: Dataset,
  own: Candidate,
  entry: TimetableEntry,
  period: TemplatePeriod,
  elsewhere: readonly Taken[],
  courses: readonly Course[],
  window: Window,
  counts: Counts = () => true,
): FoundConflict[] {
  const section = sectionBy(data, own.sectionId)!;
  const base = {
    ...nothing,
    entryIds: [entry.id],
    weekday: entry.weekday,
    startsAt: period.startsAt,
    endsAt: period.endsAt,
    subjectId: entry.subjectId,
  };
  const found: FoundConflict[] = [];
  const add = (code: ConflictCode, more: Partial<FoundConflict> = {}) =>
    found.push({ ...base, code, severity: 'blocking', ...more });
  const teacher = entry.teacherId ? (data.people[entry.teacherId]?.name ?? null) : null;
  const room = data.rooms.find((row) => row.id === entry.roomId);

  const course = courses.find((item) => item.subjectId === entry.subjectId);
  if (!course) add('subject_not_planned');
  if (!entry.teacherId) add('teacher_missing');
  else if (!isTeacher(data, entry.teacherId)) add('teacher_inactive', { person: teacher });
  else if (course && !course.teacherIds.includes(entry.teacherId)) {
    add('teacher_not_assigned', { person: teacher });
  }

  if (!entry.roomId) add('room_missing', { severity: 'warning' });
  else if (room?.status !== 'active' || room.availability !== 'available') {
    add('room_unavailable', { person: room?.name ?? null });
  } else {
    const students = seated(data, section.id).length;
    if (room.campusId !== section.campusId) add('room_other_campus', { person: room.name });
    if (room.capacity < students) {
      add('room_too_small', { person: room.name, count: students, limit: room.capacity });
    }
  }

  for (const limit of data.availability) {
    if (limit.weekday !== entry.weekday || !timesOverlap(limit, period)) continue;
    const times = { startsAt: limit.startsAt, endsAt: limit.endsAt };
    const blocked = limit.strength === 'blocked';
    const severity = blocked ? 'blocking' : 'warning';
    if (limit.kind === 'teacher' && limit.recordId === entry.teacherId) {
      add(blocked ? 'teacher_unavailable' : 'teacher_avoid', {
        ...times,
        severity,
        person: teacher,
      });
    } else if (limit.kind === 'room' && limit.recordId === entry.roomId) {
      const person = room?.name ?? null;
      add(blocked ? 'room_blocked' : 'room_reserved', { ...times, severity, person });
    } else if (limit.kind === 'section' && limit.recordId === section.id && blocked) {
      add('section_unavailable', times);
    }
  }

  for (const other of elsewhere) {
    if (other.weekday !== entry.weekday || !timesOverlap(other, period)) continue;
    const meets = {
      severity: other.draft ? ('warning' as const) : ('blocking' as const),
      startsAt: other.startsAt > period.startsAt ? other.startsAt : period.startsAt,
      endsAt: other.endsAt < period.endsAt ? other.endsAt : period.endsAt,
      other,
    };
    if (entry.teacherId && other.teacherId === entry.teacherId) {
      add(other.draft ? 'teacher_overlap_draft' : 'teacher_overlap', { ...meets, person: teacher });
    }
    if (entry.roomId && other.roomId === entry.roomId) {
      const person = room?.name ?? null;
      add(other.draft ? 'room_overlap_draft' : 'room_overlap', { ...meets, person });
    }
  }

  const covering = data.covers.filter(
    (row) =>
      row.status === 'assigned' &&
      row.teacherId === entry.teacherId &&
      row.sectionId !== own.sectionId &&
      row.date >= window.from &&
      row.date <= window.to &&
      weekdayOf(row.date) === entry.weekday &&
      timesOverlap(row, period),
  );
  if (covering.length > 0) {
    // It blocks whoever asks. How many there are is only said of those the caller may see.
    const seen = covering.filter((row) => counts(row.sectionId, row.subjectId)).length;
    add('cover_overlap', { person: teacher, count: seen || null });
  }
  return found;
}

/**
 * Everything that is wrong with a routine, and everything worth a second look.
 * Only "blocking" ones stop a publication. Recommended limits never do.
 */
export function findConflicts(
  data: Dataset,
  own: Candidate,
  { window, together, counts = () => true }: Options,
): FoundConflict[] {
  const found: FoundConflict[] = [];
  const section = sectionBy(data, own.sectionId)!;
  const template = templateBy(data, own.templateId);
  const shift = data.shifts.find((row) => row.id === section.shiftId);
  const courses = coursesOf(data, own.sectionId);
  const elsewhere = lessonsElsewhere(data, own, window, together);
  const { weekend } = data.settings.preferences;
  const add = (code: ConflictCode, more: Partial<FoundConflict> = {}) =>
    found.push({ ...nothing, code, severity: 'blocking', ...more });

  if (section.status !== 'active' || shift?.status !== 'active') add('section_unavailable');
  if (template?.status !== 'active' || !templateFits(template, section)) add('template_unusable');
  if (own.status !== 'published') {
    const later = data.timetables.some(
      (row) =>
        row.id !== own.id &&
        row.sectionId === own.sectionId &&
        row.status === 'published' &&
        (row.effectiveFrom ?? '') >= window.from,
    );
    if (later) add('version_overlap');
  }

  const placed: { entry: TimetableEntry; period: TemplatePeriod }[] = [];
  for (const entry of own.entries) {
    const at = { entryIds: [entry.id], weekday: entry.weekday, subjectId: entry.subjectId };
    if (weekend.includes(entry.weekday)) {
      add('no_school_day', at);
      continue;
    }
    const period = periodOf(template, entry);
    if (!period) {
      add('period_missing', at);
      continue;
    }
    const times = { startsAt: period.startsAt, endsAt: period.endsAt };
    if (period.kind !== 'lesson') {
      add('break_period', { ...at, ...times });
      continue;
    }
    if (shift && (period.startsAt < shift.startsAt || period.endsAt > shift.endsAt)) {
      add('outside_shift', { ...at, ...times });
    }
    const twin = placed.find(
      (other) => other.entry.weekday === entry.weekday && timesOverlap(other.period, period),
    );
    if (twin) add('section_overlap', { ...at, ...times, entryIds: [twin.entry.id, entry.id] });
    placed.push({ entry, period });
    found.push(...entryConflicts(data, own, entry, period, elsewhere, courses, window, counts));
  }

  // How often each subject comes in a week.
  const openDays = new Set(template?.days.flatMap((day) => day.weekdays) ?? []);
  for (const course of courses) {
    const lessons = placed.filter((item) => item.entry.subjectId === course.subjectId);
    const at = { subjectId: course.subjectId, count: lessons.length };
    if (lessons.length < course.requiredPeriods) {
      add('too_few_periods', { ...at, limit: course.requiredPeriods });
    } else if (course.recommendedPeriods !== null && lessons.length !== course.recommendedPeriods) {
      add('other_than_recommended', {
        ...at,
        severity: 'warning',
        limit: course.recommendedPeriods,
      });
    }
    const days = Map.groupBy(lessons, (item) => item.entry.weekday);
    for (const [weekday, same] of days) {
      if (same.length < 2 || days.size >= openDays.size) continue;
      add('subject_repeated', {
        severity: 'warning',
        entryIds: same.map((item) => item.entry.id),
        weekday,
        subjectId: course.subjectId,
        count: same.length,
      });
    }
  }

  // How much each teacher has. Recommended limits, so they only warn.
  const limits = data.scheduling;
  const teacherIds = new Set(
    own.entries.map((entry) => entry.teacherId).filter((id) => id !== null),
  );
  for (const teacherId of teacherIds) {
    const person = data.people[teacherId]?.name ?? null;
    const all = [
      ...placed
        .filter((item) => item.entry.teacherId === teacherId)
        .map(({ entry, period }) => ({
          id: entry.id,
          weekday: entry.weekday,
          startsAt: period.startsAt,
          endsAt: period.endsAt,
        })),
      ...elsewhere
        .filter(
          (item) =>
            item.teacherId === teacherId && !item.draft && counts(item.sectionId, item.subjectId),
        )
        .map((item) => ({ ...item, id: null })),
    ];
    const warn = (
      code: ConflictCode,
      rows: typeof all,
      count: number,
      limit: number,
      weekday: Weekday | null,
    ) => {
      const entryIds = rows.map((row) => row.id).filter((id) => id !== null);
      if (count > limit && entryIds.length > 0) {
        add(code, { severity: 'warning', entryIds, weekday, person, count, limit });
      }
    };
    warn('too_many_in_week', all, all.length, limits.maxLessonsPerWeek, null);
    for (const [weekday, rows] of Map.groupBy(all, (row) => row.weekday)) {
      warn('too_many_in_day', rows, rows.length, limits.maxLessonsPerDay, weekday);
      warn('too_many_in_row', rows, longestRun(rows), limits.maxLessonsInRow, weekday);
    }
  }

  if (own.status !== 'published') {
    const ending = coversAfter(data, own.sectionId, own, window.from).filter((row) => !row.entry);
    if (ending.length > 0) add('covers_end', { severity: 'warning', count: ending.length });
  }
  return found;
}

/**
 * The covers of a section that still have to take place, each with its lesson once a routine
 * applies from a day on, up to a last day if it has one. Without such a lesson a cover ends.
 * What has already been taught stays as it was.
 */
export function coversAfter(
  data: Dataset,
  sectionId: string,
  own: Pick<Candidate, 'templateId' | 'entries'> | undefined,
  from: string,
  to?: string,
) {
  const template = own && templateBy(data, own.templateId);
  return data.covers
    .filter(
      (cover) =>
        cover.status === 'assigned' &&
        cover.sectionId === sectionId &&
        cover.date >= from &&
        (!to || cover.date <= to) &&
        !lessonOver(cover),
    )
    .map((cover) => ({
      cover,
      entry: own?.entries.find((entry) => {
        const period = periodOf(template, entry);
        return (
          period?.kind === 'lesson' &&
          entry.weekday === weekdayOf(cover.date) &&
          coversLesson(cover, { ...entry, ...period, sectionId })
        );
      }),
    }));
}

/** The window in which a saved version matters from today on. */
export function ownWindow(data: Dataset, row: TimetableRow, today: string): Window {
  if (row.status !== 'published') return windowOf(data, row.sectionId, today);
  const span = spanOf(data, row);
  return { from: span.from > today ? span.from : today, to: span.to };
}

/** Past and withdrawn versions are history. Nothing about them needs correcting any more. */
export const isHistory = (data: Dataset, row: TimetableRow) =>
  ['past', 'withdrawn'].includes(stateOf(data, row));

/** Rooms for a section: its own first, then the smallest that is big enough. */
function roomsFor(data: Dataset, sectionId: string) {
  const section = sectionBy(data, sectionId)!;
  const students = seated(data, sectionId).length;
  const usable = data.rooms.filter(
    (room) =>
      room.status === 'active' &&
      room.availability === 'available' &&
      room.campusId === section.campusId &&
      room.capacity >= students,
  );
  return [
    ...usable.filter((room) => room.id === section.roomId),
    ...usable
      .filter((room) => room.id !== section.roomId && room.category === 'classroom')
      .sort((a, b) => a.capacity - b.capacity || a.code.localeCompare(b.code)),
  ];
}

/**
 * Lessons that fit without a blocking conflict. The order is fixed: the subject that
 * misses the most periods first, then the one with fewest lessons that day, then its
 * code. It is a list of what is possible, and claims nothing more.
 */
export function suggestLessons(
  data: Dataset,
  own: Candidate,
  window: Window,
  slot?: { weekday: Weekday; periodId: string },
): LessonSuggestion[] {
  const template = templateBy(data, own.templateId);
  const courses = coursesOf(data, own.sectionId);
  const elsewhere = lessonsElsewhere(data, own, window);
  const rooms = roomsFor(data, own.sectionId);
  const code = (id: string) => data.subjects.find((row) => row.id === id)?.code ?? '';
  const entries = [...own.entries];

  const fitting = (weekday: Weekday, period: TemplatePeriod): LessonSuggestion[] => {
    const taken = entries.some(
      (entry) =>
        entry.weekday === weekday &&
        timesOverlap(periodOf(template, entry) ?? { startsAt: '', endsAt: '' }, period),
    );
    if (taken) return [];
    return courses
      .map((course) => {
        const lessons = entries.filter((entry) => entry.subjectId === course.subjectId);
        return {
          course,
          remaining: Math.max(0, course.requiredPeriods - lessons.length),
          sameDay: lessons.filter((entry) => entry.weekday === weekday).length,
        };
      })
      .sort(
        (a, b) =>
          b.remaining - a.remaining ||
          a.sameDay - b.sameDay ||
          code(a.course.subjectId).localeCompare(code(b.course.subjectId)),
      )
      .flatMap(({ course, remaining, sameDay }) =>
        course.teacherIds.flatMap((teacherId) => {
          if (!slot && (remaining === 0 || sameDay > 1)) return [];
          const blocks = (roomId: string | null) =>
            entryConflicts(
              data,
              own,
              {
                id: 'try',
                weekday,
                periodId: period.id,
                subjectId: course.subjectId,
                teacherId,
                roomId,
              },
              period,
              elsewhere,
              courses,
              window,
            ).filter((item) => item.severity === 'blocking');
          if (blocks(null).length > 0) return [];
          const room = rooms.find((item) => blocks(item.id).length === 0);
          return [
            {
              weekday,
              periodId: period.id,
              subjectId: course.subjectId,
              teacherId,
              roomId: room?.id ?? null,
              remaining,
            },
          ];
        }),
      );
  };

  const { weekend, weekStartsOn } = data.settings.preferences;
  if (slot) {
    const period = periodOf(template, slot);
    if (period?.kind !== 'lesson' || weekend.includes(slot.weekday)) return [];
    return fitting(slot.weekday, period);
  }
  const chosen: LessonSuggestion[] = [];
  // Twice through the week: once for one lesson of a subject each day, then for what is left.
  for (const repeats of [0, 1]) {
    for (const weekday of weekdaysFrom(weekStartsOn)) {
      if (weekend.includes(weekday)) continue;
      for (const period of dayPlan(template, weekday)?.periods ?? []) {
        if (period.kind !== 'lesson') continue;
        const pick = fitting(weekday, period).find(
          (item) =>
            entries.filter(
              (entry) => entry.weekday === weekday && entry.subjectId === item.subjectId,
            ).length <= repeats,
        );
        if (!pick) continue;
        chosen.push(pick);
        entries.push({ id: `pick-${chosen.length}`, ...pick });
      }
    }
  }
  return chosen;
}

export const timetableName = (data: Dataset, row: Pick<TimetableRow, 'sectionId'>) =>
  sectionName(data, sectionBy(data, row.sectionId)!);
