import type {
  CalendarEvent,
  NamedRef,
  ScheduledLesson,
  ScheduleDay,
  Session,
  TemplatePeriod,
  TimetableEntry,
  TimetableState,
  Weekday,
} from '@/api/types';
import { scopesOf } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { daysBetween, weekdayOf } from '@/shared/school-time';
import { clock, today } from '../clock';
import { plain, sectionName } from './names';
import type { CoverRow, Dataset, PeriodTemplateRow, Saved, TimetableRow } from './types';

type Section = Dataset['sections'][number];

export const sectionBy = (data: Dataset, id: string) => data.sections.find((row) => row.id === id);
export const templateBy = (data: Dataset, id: string) =>
  data.periodTemplates.find((row) => row.id === id);

export const sectionRef = (data: Dataset, id: string): NamedRef => {
  const section = sectionBy(data, id);
  return { id, name: section ? sectionName(data, section) : plain('—') };
};
export const subjectRef = (data: Dataset, id: string): NamedRef => ({
  id,
  name: data.subjects.find((row) => row.id === id)?.name ?? plain('—'),
});
export const personRef = (data: Dataset, id: string): NamedRef => ({
  id,
  name: data.people[id]?.name ?? plain('—'),
});
export const roomRef = (data: Dataset, id: string | null): NamedRef | null =>
  id ? { id, name: data.rooms.find((row) => row.id === id)?.name ?? plain('—') } : null;

/** The dates a published routine is in force. It never outlives its academic year. */
export function spanOf(data: Dataset, row: TimetableRow) {
  const section = sectionBy(data, row.sectionId)!;
  const year = data.years.find((item) => item.id === section.yearId)!;
  return { from: row.effectiveFrom ?? year.startsOn, to: row.effectiveTo ?? year.endsOn };
}

export function stateOf(data: Dataset, row: TimetableRow, day = today()): TimetableState {
  if (row.status !== 'published') return row.status;
  const { from, to } = spanOf(data, row);
  if (to < day) return 'past';
  return from > day ? 'upcoming' : 'running';
}

/** The routine that was, is or will be in force for a section on one date. */
export const routineOn = (data: Dataset, sectionId: string, day: string) =>
  data.timetables.find(
    (row) => row.sectionId === sectionId && stateOf(data, row, day) === 'running',
  );

export const dayPlan = (template: PeriodTemplateRow | undefined, weekday: Weekday) =>
  template?.days.find((day) => day.weekdays.includes(weekday));

export const periodOf = (
  template: PeriodTemplateRow | undefined,
  { weekday, periodId }: Pick<TimetableEntry, 'weekday' | 'periodId'>,
): TemplatePeriod | undefined =>
  dayPlan(template, weekday)?.periods.find((period) => period.id === periodId);

const closing: ReadonlySet<CalendarEvent['category']> = new Set(['holiday', 'closure']);

/** What the institution calendar says about a date. The weekend comes from the settings. */
export function calendarOn(data: Dataset, day: string) {
  const events = data.events.filter(
    (row) => row.status === 'scheduled' && row.startsOn <= day && row.endsOn >= day,
  );
  const weekend = data.settings.preferences.weekend.includes(weekdayOf(day));
  const closed = events.some((row) => closing.has(row.category));
  const examination = events.some((row) => row.category === 'examination');
  return {
    events,
    open: !weekend && !closed,
    paused: closed || (examination && data.scheduling.examinationsPauseLessons),
  };
}

/** Names one lesson on one date, without saving a record for each. */
export const lessonIdOf = (day: string, timetableId: string, entryId: string) =>
  [day, timetableId, entryId].join('~');

export interface DatedLesson {
  id: string;
  date: string;
  timetable: TimetableRow;
  entry: TimetableEntry;
  section: Section;
  period: TemplatePeriod;
  paused: boolean;
  cover: CoverRow | undefined;
}

const activeCovers = (data: Dataset, day: string) =>
  data.covers.filter((row) => row.date === day && row.status === 'assigned');

/**
 * A cover belongs to one lesson: the same section, subject and regular teacher, from the same
 * minute to the same minute. A lesson that is longer or later is another one. Whoever covers
 * was only found free for the time that was saved.
 */
export const coversLesson = (
  cover: Pick<CoverRow, 'sectionId' | 'subjectId' | 'startsAt' | 'endsAt' | 'regularTeacherId'>,
  lesson: Pick<TimetableEntry, 'subjectId' | 'teacherId'> &
    Pick<TemplatePeriod, 'startsAt' | 'endsAt'> & { sectionId: string },
) =>
  cover.sectionId === lesson.sectionId &&
  cover.subjectId === lesson.subjectId &&
  cover.regularTeacherId === lesson.teacherId &&
  cover.startsAt === lesson.startsAt &&
  cover.endsAt === lesson.endsAt;

/** Every lesson of a date, from whichever version was in force on it. */
export function lessonsOn(data: Dataset, day: string): DatedLesson[] {
  const { open, paused } = calendarOn(data, day);
  const weekday = weekdayOf(day);
  if (!open && !paused) return [];
  const covers = activeCovers(data, day);
  return data.timetables
    .filter((row) => stateOf(data, row, day) === 'running')
    .flatMap((timetable) => {
      const section = sectionBy(data, timetable.sectionId)!;
      const template = templateBy(data, timetable.templateId);
      return timetable.entries.flatMap((entry) => {
        const period = entry.weekday === weekday ? periodOf(template, entry) : undefined;
        if (!period || period.kind !== 'lesson') return [];
        const own = { ...entry, ...period, sectionId: section.id };
        return {
          id: lessonIdOf(day, timetable.id, entry.id),
          date: day,
          timetable,
          entry,
          section,
          period,
          paused,
          cover: paused ? undefined : covers.find((cover) => coversLesson(cover, own)),
        };
      });
    })
    .sort(
      (a, b) =>
        a.period.startsAt.localeCompare(b.period.startsAt) ||
        a.section.code.localeCompare(b.section.code, 'en', { numeric: true }),
    );
}

export function findLesson(data: Dataset, lessonId: string): DatedLesson | undefined {
  const [day] = lessonId.split('~');
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  return lessonsOn(data, day).find((lesson) => lesson.id === lessonId);
}

export function lessonView(data: Dataset, lesson: DatedLesson): ScheduledLesson {
  const { entry, period, section, cover } = lesson;
  return {
    id: lesson.id,
    date: lesson.date,
    timetableId: lesson.timetable.id,
    section: sectionRef(data, section.id),
    shiftId: section.shiftId,
    period: { id: period.id, number: period.number, name: period.name },
    subject: subjectRef(data, entry.subjectId),
    room: roomRef(data, entry.roomId),
    teacher: entry.teacherId ? personRef(data, entry.teacherId) : null,
    startsAt: period.startsAt,
    endsAt: period.endsAt,
    over: lessonOver({ date: lesson.date, endsAt: lesson.period.endsAt }),
    state: lesson.paused ? 'paused' : 'planned',
    cover: cover ? { id: cover.id, teacher: personRef(data, cover.teacherId) } : null,
  };
}

/** Whether a lesson has already ended, by the school's own clock. */
export const lessonOver = ({ date, endsAt }: { date: string; endsAt: string }) =>
  `${date}T${endsAt}` <= clock.now.slice(0, 16);

/**
 * Whether families may read about an event. Dates such as "question papers due" are about the
 * work of the staff. Every answer to a student or a guardian that carries events goes through this.
 */
export const forFamilies = ({ category }: Pick<CalendarEvent, 'category'>) =>
  category !== 'important_date';

export const eventView = ({ id, title, category }: Saved<CalendarEvent>) => ({
  id,
  title,
  category,
});

/**
 * One date as a page shows it. Breaks and assemblies come along only for the shifts
 * that have a lesson in the answer, so they say nothing about the rest of the school.
 */
export function dayView(
  data: Dataset,
  day: string,
  lessons: readonly DatedLesson[],
  shiftIds: ReadonlySet<string>,
): ScheduleDay {
  const { events, open } = calendarOn(data, day);
  const weekday = weekdayOf(day);
  const templates = new Map(
    lessons.map((lesson) => [
      lesson.timetable.templateId,
      templateBy(data, lesson.timetable.templateId),
    ]),
  );
  const seen = new Set<string>();
  const pauses = [...templates.values()].flatMap((template) =>
    template && shiftIds.has(template.shiftId)
      ? (dayPlan(template, weekday)?.periods ?? [])
          .filter((period) => period.kind !== 'lesson')
          .map(({ kind, name, startsAt, endsAt }) => ({
            shiftId: template.shiftId,
            kind,
            name,
            startsAt,
            endsAt,
          }))
          .filter((pause) => {
            const key = `${pause.shiftId} ${pause.startsAt} ${pause.endsAt}`;
            return !seen.has(key) && seen.add(key);
          })
      : [],
  );
  return {
    date: day,
    weekday,
    open,
    events: events.map(eventView),
    pauses,
    lessons: lessons.map((lesson) => lessonView(data, lesson)),
  };
}

/** A range of dates, limited to the lessons a test lets through. */
export function scheduleBetween(
  data: Dataset,
  from: string,
  to: string,
  keeps: (lesson: DatedLesson) => boolean,
) {
  return {
    from,
    to,
    days: daysBetween(from, to).map((day) => {
      const lessons = lessonsOn(data, day).filter(keeps);
      return dayView(data, day, lessons, new Set(lessons.map((item) => item.section.shiftId)));
    }),
  };
}

export type PlanningPermission =
  | 'timetables.view'
  | 'timetables.manage'
  | 'timetables.publish'
  | 'cover.assign'
  | 'curriculum.view'
  | 'curriculum.progress'
  | 'planning.view'
  | 'planning.manage'
  | 'students.view'
  | 'attendance.view'
  | 'attendance.record'
  | 'attendance.submit'
  | 'attendance.report'
  | 'attendance_corrections.request'
  | 'attendance_corrections.decide'
  | 'classroom.record'
  | 'discipline.view'
  | 'discipline.report'
  | 'discipline.assign_tasks'
  | 'discipline.verify'
  | 'discipline.manage'
  | 'discipline.escalate'
  | 'discipline.meetings'
  | 'discipline.resolve'
  | 'discipline.export'
  | 'exams.view'
  | 'marks.enter'
  | 'marks.approve'
  | 'results.view'
  | 'result_corrections.request'
  | 'result_corrections.decide'
  | 'questions.manage'
  | 'papers.manage'
  | 'discipline.clearance';

/** Whether a permission reaches a section, or one subject of it when that is all someone teaches. */
export const reachesCourse = (
  session: Session,
  permission: PlanningPermission,
  section: Section | undefined,
  subjectId?: string,
) =>
  section !== undefined &&
  scopesOf(session, permission).some((scope) => reachesSection(scope, section, subjectId));

/** Who prepares or publishes the routine of a section also sees it before it is published. */
export const seesDrafts = (session: Session, section: Section | undefined) =>
  reachesCourse(session, 'timetables.manage', section) ||
  reachesCourse(session, 'timetables.publish', section);
