import { http, HttpResponse } from 'msw';
import type {
  CoverCancellation,
  CoverRequest,
  OwnHomework,
  OwnRoutine,
  RoleId,
  Schedule,
  ScheduledLesson,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { isCalendarDay } from '@/shared/calendar-day';
import { addDays, daysBetween, lengthOf } from '@/shared/school-time';
import { clock, today } from '../clock';
import { audit, record } from '../data/audit';
import { coverChoices, coverView, freeTeachers, isFree, looseCovers } from '../data/covers';
import { plain } from '../data/names';
import {
  dayView,
  findLesson,
  lessonOver,
  lessonsOn,
  lessonView,
  periodOf,
  personRef,
  reachesCourse,
  scheduleBetween,
  sectionBy,
  sectionRef,
  stateOf,
  subjectRef,
  templateBy,
  type DatedLesson,
} from '../data/schedule';
import { mainEnrollment, sectionOf, studentOfMember } from '../data/students';
import type { CoverRow, Dataset } from '../data/types';
import { schoolDayView } from '../data/views';
import { demoDate, uncoveredTime } from '../fixtures/school';
import {
  bodyOf,
  fieldsProblem,
  missing,
  nextId,
  open,
  paginate,
  problem,
  queryOf,
  reasonNeeded,
  reasonOf,
  stale,
  url,
  type Context,
} from '../http';
import { isTeacher } from '../rules/academics';

const scoped = { everywhere: false };
const mostDays = 42;

/** The dates asked for, or an answer that says what is wrong with them. */
function rangeOf(request: Request) {
  const params = queryOf(request);
  const [from, to] = [params.get('from'), params.get('to')];
  if (!isCalendarDay(from)) return fieldsProblem({ from: 'required' });
  if (!isCalendarDay(to)) return fieldsProblem({ to: 'required' });
  if (to < from || to > addDays(from, mostDays - 1)) return fieldsProblem({ to: 'range' });
  return { from, to };
}

const nothingOn = (data: Dataset, from: string, to: string): Schedule =>
  scheduleBetween(data, from, to, () => false);

/** Adds covers of classes that have no routine, in the order of the day. */
function withLoose(data: Dataset, schedule: Schedule, keeps: (row: CoverRow) => boolean): Schedule {
  return {
    ...schedule,
    days: schedule.days.map((day) => {
      const loose = looseCovers(data, day.date)
        .filter(({ row }) => keeps(row))
        .map(({ row: _, ...lesson }) => lesson);
      return loose.length === 0
        ? day
        : {
            ...day,
            lessons: [...day.lessons, ...loose].sort((a, b) =>
              a.startsAt.localeCompare(b.startsAt),
            ),
          };
    }),
  };
}

const reading = [
  http.get(url('/schedule'), async (info) => {
    const context = await open(info, 'timetables.view', scoped);
    if (context instanceof Response) return context;
    const range = rangeOf(info.request);
    if (range instanceof Response) return range;
    const data = context.read();
    if (context.empty) return HttpResponse.json(nothingOn(data, range.from, range.to));
    const params = queryOf(info.request);
    const wanted = (key: string, ...values: (string | null | undefined)[]) =>
      !params.get(key) || values.includes(params.get(key));
    const keeps = (
      section: Dataset['sections'][number],
      subjectId: string,
      roomId: string | null,
      ...teachers: (string | null | undefined)[]
    ) =>
      reachesCourse(context.session, 'timetables.view', section, subjectId) &&
      wanted('campusId', section.campusId) &&
      wanted('shiftId', section.shiftId) &&
      wanted('classId', section.classId) &&
      wanted('sectionId', section.id) &&
      wanted('roomId', roomId) &&
      wanted('teacherId', ...teachers);
    const schedule = scheduleBetween(data, range.from, range.to, ({ section, entry, cover }) =>
      keeps(section, entry.subjectId, entry.roomId, entry.teacherId, cover?.teacherId),
    );
    return HttpResponse.json(
      withLoose(data, schedule, (row) =>
        keeps(
          sectionBy(data, row.sectionId)!,
          row.subjectId,
          row.roomId,
          row.regularTeacherId,
          row.teacherId,
        ),
      ),
    );
  }),
];

/** Whoever really stands in the class: the cover teacher when there is one. */
const taughtBy = (lesson: ScheduledLesson) => (lesson.cover ?? lesson).teacher?.id;

function ownRoutine(data: Dataset, me: string, from: string, to: string): OwnRoutine {
  const mine = ({ entry, cover }: DatedLesson) => entry.teacherId === me || cover?.teacherId === me;
  const between = (first: string, last: string) =>
    withLoose(
      data,
      scheduleBetween(data, first, last, mine),
      (row) => row.teacherId === me || row.regularTeacherId === me,
    );
  const schedule = between(from, to);
  const ahead = between(today(), addDays(today(), 14)).days.flatMap((day) => day.lessons);
  const running = data.timetables.filter((row) => stateOf(data, row) === 'running');
  const regular = running.flatMap((row) =>
    row.entries
      .filter((entry) => entry.teacherId === me)
      .map((entry) => ({
        sectionId: row.sectionId,
        subjectId: entry.subjectId,
        period: periodOf(templateBy(data, row.templateId), entry),
      })),
  );
  const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
  const teaches = data.mappings
    .filter((row) => row.status === 'active' && years.has(row.yearId))
    .flatMap((row) =>
      row.teachers
        .filter((item) => item.teacherId === me)
        .map((item) => ({ sectionId: item.sectionId, subjectId: row.subjectId })),
    );
  return {
    ...schedule,
    now: clock.now,
    next:
      ahead.find(
        (lesson) => lesson.state === 'planned' && taughtBy(lesson) === me && !lessonOver(lesson),
      ) ?? null,
    teaches: teaches.map(({ sectionId, subjectId }) => ({
      section: sectionRef(data, sectionId),
      subject: subjectRef(data, subjectId),
      lessons: regular.filter(
        (item) => item.sectionId === sectionId && item.subjectId === subjectId,
      ).length,
    })),
    workload: {
      lessons: regular.length,
      minutes: regular.reduce((sum, { period }) => sum + (period ? lengthOf(period) : 0), 0),
      covers: schedule.days
        .flatMap((day) => day.lessons)
        .filter((lesson) => lesson.cover?.teacher.id === me).length,
      recommended: data.scheduling.maxLessonsPerWeek,
      sample: data.scheduling.sample,
    },
  };
}

const holdsRole = ({ session }: Context, role: RoleId) =>
  session.membership?.assignments.some((item) => item.role === role) ?? false;

/** The student someone may ask about: themself, or a child whose link is verified. */
function ownStudent(context: Context, data: Dataset, studentId: unknown) {
  const member = context.session.membership!.id;
  const self = holdsRole(context, 'student') ? studentOfMember(data, member) : undefined;
  if (self && self.id === studentId) return self;
  const linked =
    holdsRole(context, 'guardian') &&
    data.guardianLinks.some(
      (row) => row.memberId === member && row.status === 'verified' && row.studentId === studentId,
    );
  return linked ? data.students.find((row) => row.id === studentId) : undefined;
}

const own = [
  http.get(url('/me/routine'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const range = rangeOf(info.request);
    if (range instanceof Response) return range;
    const data = context.read();
    const me = context.session.user.id;
    if (!isTeacher(data, me)) return problem(403, 'forbidden', 'Only for someone who teaches');
    const routine = ownRoutine(data, me, range.from, range.to);
    return HttpResponse.json(
      context.empty
        ? {
            ...routine,
            ...nothingOn(data, range.from, range.to),
            next: null,
            teaches: [],
            workload: { ...routine.workload, lessons: 0, minutes: 0, covers: 0 },
          }
        : routine,
    );
  }),

  http.get(url('/me/students/:studentId/routine'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const range = rangeOf(info.request);
    if (range instanceof Response) return range;
    const data = context.read();
    const student = ownStudent(context, data, info.params.studentId);
    if (!student) return missing();
    const main = mainEnrollment(data, student.id);
    const sectionId = main && sectionOf(data, main).id;
    return HttpResponse.json(
      scheduleBetween(data, range.from, range.to, (lesson) => lesson.section.id === sectionId),
    );
  }),

  http.get(url('/me/students/:studentId/homework'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const data = context.read();
    const student = ownStudent(context, data, info.params.studentId);
    if (!student) return missing();
    const sectionId = mainEnrollment(data, student.id)?.sectionId;
    return HttpResponse.json(
      data.homework
        .filter(
          (row) =>
            row.sectionId === sectionId && row.status === 'published' && row.assignedOn <= today(),
        )
        .sort((a, b) => b.dueOn.localeCompare(a.dueOn))
        .map((row): OwnHomework => ({
          id: row.id,
          kind: row.kind,
          title: row.title,
          instructions: row.instructions,
          subject: subjectRef(data, row.subjectId),
          teacher: personRef(data, row.teacherId),
          assignedOn: row.assignedOn,
          dueOn: row.dueOn,
          files: row.files,
        })),
    );
  }),
];

const reachesLesson = (context: Context, { section, entry }: DatedLesson) =>
  reachesCourse(context.session, 'cover.assign', section, entry.subjectId);

function assign(
  context: Context,
  data: Dataset,
  facts: Omit<CoverRow, 'id' | 'version' | 'status' | 'assignedById' | 'assignedAt'>,
) {
  const row: CoverRow = {
    id: nextId(data, 'cov'),
    version: 1,
    status: 'assigned',
    ...facts,
    assignedById: context.session.user.id,
    assignedAt: clock.now,
  };
  data.covers.unshift(row);
  const section = sectionRef(data, row.sectionId).name;
  const teacher = personRef(data, row.teacherId).name;
  audit(data, context.session, {
    action: 'assigned',
    resource: 'cover',
    resourceId: row.id,
    resourceName: section,
    changes: [
      { field: 'coverTeacher', before: null, after: teacher },
      { field: 'date', before: null, after: plain(row.date) },
    ],
    reason: row.reason,
  });
  record(data, context.session, 'staff', {
    en: `sent ${teacher.en} to cover ${section.en}`,
    bn: `${section.bn}-এ ${teacher.bn}-কে বদলি শিক্ষক দিয়েছেন`,
  });
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'timetable',
    title: {
      en: `You cover ${section.en} on ${row.date}, ${row.startsAt}`,
      bn: `${row.date} তারিখ ${row.startsAt}-এ ${section.bn}-এ আপনার বদলি ক্লাস`,
    },
    at: clock.now,
    target: 'routines',
    to: { userId: row.teacherId },
  });
  return row;
}

const covers = [
  http.post(url('/cover-assignments'), async (info) => {
    const context = await open(info, 'cover.assign', scoped);
    if (context instanceof Response) return context;
    const { lessonId, teacherId, reason } = await bodyOf<CoverRequest>(info.request);

    if (!String(lessonId).includes('~')) {
      // The overview's school day answers with the whole school, so it needs the whole school.
      if (!canEverywhere(context.session, 'cover.assign')) {
        return problem(403, 'forbidden', 'Requires cover.assign');
      }
      return context.change((data) => {
        const day = schoolDayView(data);
        const lesson =
          day.uncovered.some((item) => item.id === lessonId) &&
          data.lessons.find((item) => item.id === lessonId);
        const offered = day.availableTeachers.some((item) => item.id === teacherId);
        const time = { date: demoDate, ...uncoveredTime };
        if (!lesson || !offered || !isFree(data, teacherId, time)) {
          return problem(409, 'conflict', 'Already covered or teacher busy');
        }
        const { sectionId, subjectId } = lesson;
        assign(context, data, {
          ...time,
          sectionId,
          subjectId,
          roomId: sectionBy(data, sectionId)!.roomId,
          regularTeacherId: lesson.teacherId,
          teacherId,
          reason: reasonOf(reason),
        });
        return HttpResponse.json(schoolDayView(data));
      });
    }

    return context.change((data) => {
      const lesson = findLesson(data, lessonId);
      if (!lesson || !reachesLesson(context, lesson)) return missing();
      const { period, entry, section } = lesson;
      const time = { date: lesson.date, startsAt: period.startsAt, endsAt: period.endsAt };
      if (lesson.paused) return problem(409, 'conflict', 'No lesson then', { lessonId: 'paused' });
      if (lessonOver(time)) return problem(409, 'conflict', 'It is over', { lessonId: 'over' });
      if (lesson.cover) return problem(409, 'conflict', 'Covered', { lessonId: 'covered' });
      if (!entry.teacherId) return missing();
      if (!freeTeachers(data, lesson).some((item) => item.userId === teacherId)) {
        return problem(409, 'conflict', 'Not free then', { teacherId: 'not_free' });
      }
      const why = reasonOf(reason);
      if (!why) return reasonNeeded();
      const row = assign(context, data, {
        ...time,
        sectionId: section.id,
        subjectId: entry.subjectId,
        roomId: entry.roomId,
        regularTeacherId: entry.teacherId,
        teacherId,
        reason: why,
      });
      return HttpResponse.json(coverView(data, context.session, row), { status: 201 });
    });
  }),

  http.get(url('/cover-assignments/day'), async (info) => {
    const context = await open(info, 'cover.assign', scoped);
    if (context instanceof Response) return context;
    const day = queryOf(info.request).get('date');
    if (!isCalendarDay(day)) return fieldsProblem({ date: 'required' });
    const data = context.read();
    const lessons = context.empty
      ? []
      : lessonsOn(data, day).filter((lesson) => reachesLesson(context, lesson));
    return HttpResponse.json(
      dayView(data, day, lessons, new Set(lessons.map((item) => item.section.shiftId))),
    );
  }),

  http.get(url('/cover-assignments/options'), async (info) => {
    const context = await open(info, 'cover.assign', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const lesson = findLesson(data, queryOf(info.request).get('lessonId') ?? '');
    if (!lesson || !reachesLesson(context, lesson)) return missing();
    return HttpResponse.json({
      lesson: lessonView(data, lesson),
      teachers: context.empty || lesson.paused ? [] : coverChoices(data, context.session, lesson),
    });
  }),

  http.get(url('/cover-assignments'), async (info) => {
    const context = await open(info, 'cover.assign', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const rows = data.covers
      .filter(
        (row) =>
          reachesCourse(
            context.session,
            'cover.assign',
            sectionBy(data, row.sectionId),
            row.subjectId,
          ) &&
          (!params.get('from') || row.date >= params.get('from')!) &&
          (!params.get('to') || row.date <= params.get('to')!) &&
          (!params.get('status') || row.status === params.get('status')),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || a.startsAt.localeCompare(b.startsAt));
    const page = paginate(context.empty ? [] : rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => coverView(data, context.session, row)),
    });
  }),

  http.post(url('/cover-assignments/:coverId/cancellation'), async (info) => {
    const context = await open(info, 'cover.assign', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<CoverCancellation>(info.request);
    return context.change((data) => {
      const row = data.covers.find((item) => item.id === info.params.coverId);
      const section = row && sectionBy(data, row.sectionId);
      if (!row || !reachesCourse(context.session, 'cover.assign', section, row.subjectId)) {
        return missing();
      }
      if (row.version !== body.version) return stale();
      if (!coverView(data, context.session, row).mayCancel) {
        return problem(409, 'conflict', 'It is over or already cancelled');
      }
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      row.status = 'cancelled';
      row.version += 1;
      row.cancelledById = context.session.user.id;
      row.cancelledAt = clock.now;
      row.cancelReason = reason;
      const name = sectionRef(data, row.sectionId).name;
      audit(data, context.session, {
        action: 'status_changed',
        resource: 'cover',
        resourceId: row.id,
        resourceName: name,
        changes: [{ field: 'status', before: plain('assigned'), after: plain('cancelled') }],
        reason,
      });
      data.notifications.unshift({
        id: nextId(data, 'ntf'),
        kind: 'timetable',
        title: {
          en: `You no longer cover ${name.en} on ${row.date}, ${row.startsAt}`,
          bn: `${row.date} তারিখ ${row.startsAt}-এ ${name.bn}-এ আপনার বদলি ক্লাস বাতিল হয়েছে`,
        },
        at: clock.now,
        target: 'routines',
        to: { userId: row.teacherId },
      });
      return HttpResponse.json(coverView(data, context.session, row));
    });
  }),
];

/** For the calendar: how much happens on each day, as far as the caller may see it. */
export const lessonsSeen = (context: Context, data: Dataset, from: string, to: string) =>
  new Map(
    daysBetween(from, to).map((day) => {
      const lessons = lessonsOn(data, day).filter(
        (lesson) =>
          !lesson.paused &&
          reachesCourse(context.session, 'timetables.view', lesson.section, lesson.entry.subjectId),
      );
      return [
        day,
        { lessons: lessons.length, covers: lessons.filter((item) => item.cover).length },
      ];
    }),
  );

export { rangeOf };
export const scheduleHandlers = [...reading, ...own, ...covers];
