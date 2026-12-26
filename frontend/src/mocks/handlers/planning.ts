import { http, HttpResponse } from 'msw';
import type {
  Homework,
  HomeworkInput,
  HomeworkUpdate,
  LessonPlan,
  LessonPlanInput,
  LessonPlanUpdate,
  PlanningOptions,
  PlanStatus,
  Session,
  StatusChange,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { isCalendarDay } from '@/shared/calendar-day';
import { daysBetween } from '@/shared/school-time';
import { clock, today } from '../clock';
import { audit, changesBetween } from '../data/audit';
import { approvedOf, chapterOf, chapterRef } from '../data/curriculum';
import { yearClosed } from '../data/links';
import { actorName, plain } from '../data/names';
import {
  calendarOn,
  findLesson,
  personRef,
  reachesCourse,
  sectionBy,
  sectionRef,
  subjectRef,
} from '../data/schedule';
import { yearRef } from '../data/students';
import type { Dataset, HomeworkRow, LessonPlanRow } from '../data/types';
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
import type { Fields } from '../rules/academics';
import { coursesOf } from '../rules/scheduling';
import { lessonsSeen, rangeOf } from './schedules';

const scoped = { everywhere: false };
const locked = () => problem(409, 'record_locked', 'This academic year is closed');

type Row = LessonPlanRow | HomeworkRow;

const manages = (data: Dataset, session: Session, row: Pick<Row, 'sectionId' | 'subjectId'>) =>
  reachesCourse(session, 'planning.manage', sectionBy(data, row.sectionId), row.subjectId);

/** A draft is the teacher's own work. Others see a plan once it is published. */
export const seesPlan = (data: Dataset, session: Session, row: Row) =>
  manages(data, session, row) ||
  (row.status !== 'draft' &&
    reachesCourse(session, 'planning.view', sectionBy(data, row.sectionId), row.subjectId));

const mayChange = (data: Dataset, session: Session, row: Row) =>
  manages(data, session, row) && !yearClosed(data, sectionBy(data, row.sectionId)!.yearId);

function planView(data: Dataset, session: Session, row: LessonPlanRow): LessonPlan {
  const section = sectionBy(data, row.sectionId)!;
  const term = data.terms.find(
    (item) =>
      item.yearId === section.yearId && item.startsOn <= row.date && item.endsOn >= row.date,
  );
  const lesson = row.lessonId ? findLesson(data, row.lessonId) : undefined;
  const chapter = chapterOf(data, row.curriculumId, row.chapterId);
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    title: row.title,
    section: sectionRef(data, row.sectionId),
    subject: subjectRef(data, row.subjectId),
    teacher: personRef(data, row.teacherId),
    year: yearRef(data, section.yearId),
    term: term ? { id: term.id, name: term.name } : null,
    date: row.date,
    lesson: lesson
      ? {
          id: lesson.id,
          startsAt: lesson.period.startsAt,
          endsAt: lesson.period.endsAt,
          period: lesson.period.name,
        }
      : null,
    chapter: chapterRef(data, row.curriculumId, row.chapterId),
    topics: chapter?.topics.filter((topic) => row.topicIds.includes(topic.id)) ?? [],
    objectives: row.objectives,
    activities: row.activities,
    materials: row.materials,
    durationMinutes: row.durationMinutes,
    notes: row.notes,
    homework: data.homework.filter(
      (item) => item.lessonPlanId === row.id && seesPlan(data, session, item),
    ).length,
    mayChange: mayChange(data, session, row),
  };
}

function homeworkView(data: Dataset, session: Session, row: HomeworkRow): Homework {
  const plan = data.lessonPlans.find((item) => item.id === row.lessonPlanId);
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    kind: row.kind,
    title: row.title,
    instructions: row.instructions,
    section: sectionRef(data, row.sectionId),
    subject: subjectRef(data, row.subjectId),
    teacher: personRef(data, row.teacherId),
    lessonPlan: plan && seesPlan(data, session, plan) ? { id: plan.id, title: plan.title } : null,
    chapter: chapterRef(data, row.curriculumId, row.chapterId),
    assignedOn: row.assignedOn,
    dueOn: row.dueOn,
    files: row.files,
    amendments: row.amendments
      .map(({ byId, ...item }) => ({ ...item, by: actorName(data, byId) }))
      .reverse(),
    mayChange: mayChange(data, session, row),
  };
}

const trimmed = (value: unknown, most: number, fields: Fields, key: string, needed = false) => {
  const text = String(value ?? '').trim();
  if (needed && !text) fields[key] = 'required';
  else if (text.length > most) fields[key] = 'too_long';
  return text;
};

/** The section, subject and teacher have to be one course of the subject plans. */
function checkCourse(
  data: Dataset,
  fields: Fields,
  input: Pick<LessonPlanInput, 'sectionId' | 'subjectId' | 'teacherId' | 'chapterId'>,
  /** A plan that already names an older version of the syllabus may keep its chapter. */
  before?: Row,
) {
  const section = sectionBy(data, input.sectionId)!;
  const course = coursesOf(data, section.id).find((item) => item.subjectId === input.subjectId);
  if (!course) fields.subjectId = 'not_planned';
  else if (!course.teacherIds.includes(input.teacherId)) fields.teacherId = 'not_assigned';
  if (!input.chapterId) return { curriculumId: null, chapter: undefined };
  const kept = before?.chapterId === input.chapterId ? before.curriculumId : null;
  const curriculumId =
    kept ??
    approvedOf(data, {
      yearId: section.yearId,
      classId: section.classId,
      subjectId: input.subjectId,
    })?.id ??
    null;
  const chapter = chapterOf(data, curriculumId, input.chapterId);
  if (!chapter) fields.chapterId = 'unknown';
  return { curriculumId, chapter };
}

const insideYear = (data: Dataset, sectionId: string, day: string) => {
  const year = data.years.find((row) => row.id === sectionBy(data, sectionId)!.yearId)!;
  return day >= year.startsOn && day <= year.endsOn;
};

function cleanPlan(data: Dataset, body: LessonPlanInput, before?: LessonPlanRow) {
  const fields: Fields = {};
  const { curriculumId, chapter } = checkCourse(data, fields, body, before);
  const input: LessonPlanInput = {
    title: trimmed(body.title, 120, fields, 'title', true),
    sectionId: body.sectionId,
    subjectId: body.subjectId,
    teacherId: body.teacherId,
    date: body.date,
    lessonId: body.lessonId || null,
    chapterId: body.chapterId || null,
    topicIds: [...new Set(Array.isArray(body.topicIds) ? body.topicIds : [])],
    objectives: trimmed(body.objectives, 1000, fields, 'objectives', true),
    activities: trimmed(body.activities, 2000, fields, 'activities'),
    materials: trimmed(body.materials, 1000, fields, 'materials'),
    durationMinutes: body.durationMinutes,
    notes: trimmed(body.notes, 1000, fields, 'notes'),
  };
  if (!isCalendarDay(input.date)) fields.date = 'required';
  else if (!insideYear(data, input.sectionId, input.date)) fields.date = 'outside';
  else if (!calendarOn(data, input.date).open) fields.date = 'closed_day';
  if (input.topicIds.some((id) => !chapter?.topics.some((topic) => topic.id === id))) {
    fields.topicIds = 'unknown';
  }
  const { durationMinutes } = input;
  if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 240) {
    fields.durationMinutes = 'number';
  }
  if (input.lessonId && input.lessonId !== before?.lessonId) {
    const lesson = findLesson(data, input.lessonId);
    const fits =
      lesson?.date === input.date &&
      lesson.section.id === input.sectionId &&
      lesson.entry.subjectId === input.subjectId;
    if (!fits) fields.lessonId = 'unknown';
  }
  // A lesson of another day cannot stay when the date moves.
  if (input.lessonId && !input.lessonId.startsWith(`${input.date}~`)) fields.lessonId = 'unknown';
  return { input: { ...input, curriculumId }, fields };
}

const fileTypes = ['application/pdf', 'image/jpeg', 'image/png'];

function cleanHomework(data: Dataset, session: Session, body: HomeworkInput, before?: HomeworkRow) {
  const fields: Fields = {};
  const { curriculumId } = checkCourse(data, fields, body, before);
  const files = Array.isArray(body.files) ? body.files : [];
  const input: HomeworkInput = {
    kind: body.kind,
    title: trimmed(body.title, 120, fields, 'title', true),
    instructions: trimmed(body.instructions, 2000, fields, 'instructions', true),
    sectionId: body.sectionId,
    subjectId: body.subjectId,
    teacherId: body.teacherId,
    lessonPlanId: body.lessonPlanId || null,
    chapterId: body.chapterId || null,
    assignedOn: body.assignedOn,
    dueOn: body.dueOn,
    files: files.map(({ name, contentType, size }) => ({
      name: String(name ?? '').trim(),
      contentType,
      size,
    })),
  };
  if (input.kind !== 'homework' && input.kind !== 'classwork') fields.kind = 'required';
  if (!isCalendarDay(input.assignedOn)) fields.assignedOn = 'required';
  else if (!insideYear(data, input.sectionId, input.assignedOn)) fields.assignedOn = 'outside';
  if (!isCalendarDay(input.dueOn)) fields.dueOn = 'required';
  else if (!insideYear(data, input.sectionId, input.dueOn)) fields.dueOn = 'outside';
  else if (!fields.assignedOn && input.dueOn < input.assignedOn) fields.dueOn = 'range';
  const goodFiles =
    files.length <= 5 &&
    input.files.every(
      ({ name, contentType, size }) =>
        name.length > 0 &&
        name.length <= 120 &&
        fileTypes.includes(contentType) &&
        Number.isInteger(size) &&
        size > 0 &&
        size <= 5_242_880,
    );
  if (!goodFiles) fields.files = 'file';
  if (input.lessonPlanId) {
    const plan = data.lessonPlans.find((row) => row.id === input.lessonPlanId);
    const fits =
      plan &&
      seesPlan(data, session, plan) &&
      plan.sectionId === input.sectionId &&
      plan.subjectId === input.subjectId;
    if (!fits) fields.lessonPlanId = 'unknown';
  }
  return { input: { ...input, curriculumId }, fields };
}

const moves: Record<PlanStatus, readonly PlanStatus[]> = {
  draft: ['published', 'archived'],
  published: ['archived'],
  archived: ['draft'],
};

type Kind = 'lesson_plan' | 'homework';

const nameOf = (data: Dataset, row: Row) => {
  const section = sectionRef(data, row.sectionId).name;
  return { en: `${row.title}, ${section.en}`, bn: `${row.title}, ${section.bn}` };
};

/** Finds a row the caller may see, and says no when they may not change it. */
function changing<T extends Row>(context: Context, data: Dataset, rows: readonly T[], id: unknown) {
  const row = rows.find((item) => item.id === id);
  if (!row || !seesPlan(data, context.session, row)) return missing();
  if (!manages(data, context.session, row)) return outOfScope();
  if (!mayChange(data, context.session, row)) return locked();
  return row;
}

/** The first refusal of a new or moved plan: the section has to lie in the caller's part. */
function placeProblem(
  context: Context,
  data: Dataset,
  input: Pick<LessonPlanInput, 'sectionId' | 'subjectId'>,
) {
  const section = sectionBy(data, input.sectionId);
  if (!section || !manages(data, context.session, input)) return outOfScope();
  return yearClosed(data, section.yearId) ? locked() : undefined;
}

function changeStatus(
  context: Context,
  data: Dataset,
  resource: Kind,
  row: Row,
  { status, version }: StatusChange,
) {
  if (row.version !== version) return stale();
  if (!moves[row.status].includes(status as PlanStatus)) {
    return problem(409, 'conflict', `Cannot go from ${row.status} to ${status}`);
  }
  if (status === 'published' && 'dueOn' in row && row.dueOn < today()) {
    return fieldsProblem({ dueOn: 'past' });
  }
  const before = row.status;
  row.status = status as PlanStatus;
  row.version += 1;
  audit(data, context.session, {
    action: status === 'archived' ? 'archived' : before === 'archived' ? 'restored' : 'published',
    resource,
    resourceId: row.id,
    resourceName: nameOf(data, row),
    changes: [{ field: 'status', before: plain(before), after: plain(status) }],
  });
  return undefined;
}

function matches(row: Row, params: URLSearchParams, first: string, last: string) {
  const wanted = (key: 'sectionId' | 'subjectId' | 'status') =>
    !params.get(key) || row[key] === params.get(key);
  return (
    wanted('sectionId') &&
    wanted('subjectId') &&
    (params.get('status') ? wanted('status') : row.status !== 'archived') &&
    (!params.get('from') || last >= params.get('from')!) &&
    (!params.get('to') || first <= params.get('to')!)
  );
}

const inClass = (data: Dataset, row: Row, classId: string | null) =>
  !classId || sectionBy(data, row.sectionId)?.classId === classId;

const lessonPlans = [
  http.get(url('/lesson-plans'), async (info) => {
    const context = await open(info, 'planning.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const rows = data.lessonPlans
      .filter(
        (row) =>
          seesPlan(data, context.session, row) &&
          matches(row, params, row.date, row.date) &&
          inClass(data, row, params.get('classId')),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    const page = paginate(context.empty ? [] : rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => planView(data, context.session, row)),
    });
  }),

  http.post(url('/lesson-plans'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<LessonPlanInput>(info.request);
    return context.change((data) => {
      const refusal = placeProblem(context, data, body);
      if (refusal) return refusal;
      const { input, fields } = cleanPlan(data, body);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const row: LessonPlanRow = { id: nextId(data, 'pln'), version: 1, status: 'draft', ...input };
      data.lessonPlans.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'lesson_plan',
        resourceId: row.id,
        resourceName: nameOf(data, row),
      });
      return HttpResponse.json(planView(data, context.session, row), { status: 201 });
    });
  }),

  http.get(url('/lesson-plans/:planId'), async (info) => {
    const context = await open(info, 'planning.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = data.lessonPlans.find((item) => item.id === info.params.planId);
    if (!row || !seesPlan(data, context.session, row)) return missing();
    return HttpResponse.json(planView(data, context.session, row));
  }),

  http.put(url('/lesson-plans/:planId'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<LessonPlanUpdate>(info.request);
    return context.change((data) => {
      const row = changing(context, data, data.lessonPlans, info.params.planId);
      if (row instanceof Response) return row;
      if (row.version !== body.version) return stale();
      if (row.status === 'archived') return problem(409, 'conflict', 'Restore it first');
      const refusal = placeProblem(context, data, body);
      if (refusal) return refusal;
      const { input, fields } = cleanPlan(data, body, row);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const changes = changesBetween(data, row, input).filter(
        ({ field }) => !['lessonId', 'chapterId', 'curriculumId', 'topicIds'].includes(field),
      );
      Object.assign(row, input);
      row.version += 1;
      audit(data, context.session, {
        action: 'updated',
        resource: 'lesson_plan',
        resourceId: row.id,
        resourceName: nameOf(data, row),
        changes,
      });
      return HttpResponse.json(planView(data, context.session, row));
    });
  }),

  http.post(url('/lesson-plans/:planId/status'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<StatusChange>(info.request);
    return context.change((data) => {
      const row = changing(context, data, data.lessonPlans, info.params.planId);
      if (row instanceof Response) return row;
      return (
        changeStatus(context, data, 'lesson_plan', row, body) ??
        HttpResponse.json(planView(data, context.session, row))
      );
    });
  }),
];

const homework = [
  http.get(url('/homework'), async (info) => {
    const context = await open(info, 'planning.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const rows = data.homework
      .filter(
        (row) =>
          seesPlan(data, context.session, row) &&
          matches(row, params, row.assignedOn, row.dueOn) &&
          inClass(data, row, params.get('classId')) &&
          (!params.get('kind') || row.kind === params.get('kind')) &&
          (!params.get('lessonPlanId') || row.lessonPlanId === params.get('lessonPlanId')),
      )
      .sort((a, b) => b.assignedOn.localeCompare(a.assignedOn));
    const page = paginate(context.empty ? [] : rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => homeworkView(data, context.session, row)),
    });
  }),

  http.post(url('/homework'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<HomeworkInput>(info.request);
    return context.change((data) => {
      const refusal = placeProblem(context, data, body);
      if (refusal) return refusal;
      const { input, fields } = cleanHomework(data, context.session, body);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const row: HomeworkRow = {
        id: nextId(data, 'hmw'),
        version: 1,
        status: 'draft',
        amendments: [],
        ...input,
      };
      data.homework.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'homework',
        resourceId: row.id,
        resourceName: nameOf(data, row),
      });
      return HttpResponse.json(homeworkView(data, context.session, row), { status: 201 });
    });
  }),

  http.get(url('/homework/:homeworkId'), async (info) => {
    const context = await open(info, 'planning.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = data.homework.find((item) => item.id === info.params.homeworkId);
    if (!row || !seesPlan(data, context.session, row)) return missing();
    return HttpResponse.json(homeworkView(data, context.session, row));
  }),

  http.put(url('/homework/:homeworkId'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<HomeworkUpdate>(info.request);
    return context.change((data) => {
      const row = changing(context, data, data.homework, info.params.homeworkId);
      if (row instanceof Response) return row;
      if (row.version !== body.version) return stale();
      if (row.status === 'archived') return problem(409, 'conflict', 'Restore it first');
      const refusal = placeProblem(context, data, body);
      if (refusal) return refusal;
      // Families already have it, so it cannot move to another class.
      if (
        row.status === 'published' &&
        (row.sectionId !== body.sectionId || row.subjectId !== body.subjectId)
      ) {
        return fieldsProblem({ sectionId: 'published' });
      }
      const { input, fields } = cleanHomework(data, context.session, body, row);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const reason = reasonOf(body.reason);
      const before = {
        title: row.title,
        instructions: row.instructions,
        assignedOn: row.assignedOn,
        dueOn: row.dueOn,
      };
      const changes = changesBetween(data, row, input).filter(
        ({ field }) => !['chapterId', 'curriculumId', 'lessonPlanId', 'files'].includes(field),
      );
      if (row.status === 'published') {
        if (!reason) return reasonNeeded();
        row.amendments.push({ at: clock.now, byId: context.session.user.id, reason, before });
      }
      Object.assign(row, input);
      row.version += 1;
      audit(data, context.session, {
        action: 'updated',
        resource: 'homework',
        resourceId: row.id,
        resourceName: nameOf(data, row),
        changes,
        reason,
      });
      return HttpResponse.json(homeworkView(data, context.session, row));
    });
  }),

  http.post(url('/homework/:homeworkId/status'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<StatusChange>(info.request);
    return context.change((data) => {
      const row = changing(context, data, data.homework, info.params.homeworkId);
      if (row instanceof Response) return row;
      return (
        changeStatus(context, data, 'homework', row, body) ??
        HttpResponse.json(homeworkView(data, context.session, row))
      );
    });
  }),
];

const shared = [
  http.get(url('/planning/options'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const order = (row: Dataset['sections'][number]) =>
      data.classes.find((item) => item.id === row.classId)?.level ?? 0;
    const courses = data.sections
      .filter((row) => row.status === 'active' && !yearClosed(data, row.yearId))
      .sort((a, b) => order(a) - order(b) || a.code.localeCompare(b.code))
      .flatMap((section) =>
        coursesOf(data, section.id)
          .filter(
            (course) =>
              course.teacherIds.length > 0 &&
              reachesCourse(context.session, 'planning.manage', section, course.subjectId),
          )
          .map((course): PlanningOptions['courses'][number] => ({
            section: sectionRef(data, section.id),
            classId: section.classId,
            subject: subjectRef(data, course.subjectId),
            teachers: course.teacherIds.map((id) => personRef(data, id)),
            chapters: (
              approvedOf(data, {
                yearId: section.yearId,
                classId: section.classId,
                subjectId: course.subjectId,
              })?.chapters ?? []
            ).map(({ id, title, topics }) => ({ id, title, topics })),
          })),
      );
    return HttpResponse.json({ today: today(), courses: context.empty ? [] : courses });
  }),

  http.get(url('/planning/calendar'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const { session } = context;
    if (!can(session, 'timetables.view') && !can(session, 'planning.view')) {
      return problem(403, 'forbidden', 'Requires timetables.view or planning.view');
    }
    const range = rangeOf(info.request);
    if (range instanceof Response) return range;
    const data = context.read();
    const seen = lessonsSeen(context, data, range.from, range.to);
    const plans = data.lessonPlans.filter(
      (row) => row.status !== 'archived' && seesPlan(data, session, row),
    );
    const work = data.homework.filter(
      (row) => row.status === 'published' && seesPlan(data, session, row),
    );
    return HttpResponse.json(
      daysBetween(range.from, range.to).map((date) => ({
        date,
        open: calendarOn(data, date).open,
        lessons: context.empty ? 0 : seen.get(date)!.lessons,
        covers: context.empty ? 0 : seen.get(date)!.covers,
        lessonPlans: context.empty ? 0 : plans.filter((row) => row.date === date).length,
        homeworkDue: context.empty ? 0 : work.filter((row) => row.dueOn === date).length,
      })),
    );
  }),
];

export const planningHandlers = [...lessonPlans, ...homework, ...shared];
