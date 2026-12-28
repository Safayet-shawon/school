import { http, HttpResponse } from 'msw';
import type {
  CaseReasonInput,
  CaseReviewInput,
  ClearanceDecisionInput,
  ClearanceReasonInput,
  CorrectionDecisionInput,
  CorrectiveTaskCommand,
  DisciplineCourse,
  DisciplineExportInput,
  DisciplineReviewer,
  EscalationInput,
  GuardianContactInput,
  IncidentCorrectionInput,
  IncidentInput,
  InterventionInput,
  InterventionOutcomeInput,
  LocalizedText,
  MeetingOutcomeInput,
  MeetingRequestInput,
  MeetingScheduleInput,
  ResolutionInput,
  Session,
  TaskChangeInput,
  TaskVerificationInput,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { isCalendarDay } from '@/shared/calendar-day';
import { addDays, daysBetween } from '@/shared/school-time';
import { clock, today } from '../clock';
import { audit } from '../data/audit';
import {
  addEvent,
  caseSummary,
  caseView,
  correctionDecisionRefusal,
  correctionRefusal,
  eligibility,
  escalationRefusal,
  isAhead,
  isOpenMeeting,
  meetingView,
  refusalOf,
  reviewLessonOf,
  reviewsTask,
  rulesOn,
  seesAll,
  seesCase,
  taskChangeRefusal,
  taskItem,
  taskState,
  tell,
  tellGuardians,
  upcomingLessons,
  verificationRefusal,
  waitsFor,
  warningOf,
  wordsOf,
  worksIn,
  type Refusal,
} from '../data/discipline';
import {
  basisOf,
  clearanceStudents,
  clearanceView,
  disciplineReport,
  placeOfClearance,
  reachesClearance,
} from '../data/discipline-reports';
import { yearClosed } from '../data/links';
import { plain } from '../data/names';
import {
  factsOn,
  findFacts,
  guardiansOf,
  reachesLesson,
  rosterOn,
  studentRef,
} from '../data/registers';
import {
  findLesson,
  lessonsOn,
  lessonView,
  personRef,
  reachesCourse,
  sectionBy,
  sectionRef,
  subjectRef,
} from '../data/schedule';
import { reachesStudent } from '../data/students';
import type {
  ClearanceRow,
  CorrectiveTaskRow,
  Dataset,
  DisciplineCaseRow,
  PlannedLesson,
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
  stale,
  url,
} from '../http';
import type { Fields } from '../rules/academics';
import { disciplineShapes as shapes } from '../rules/discipline-shapes';
import { bodyAs, type Check } from '../rules/shape';

const scoped = { everywhere: false };
const mostDays = 366;
type Permission = Parameters<typeof worksIn>[2];

const refused = (refusal: Refusal) =>
  'scope' in refusal
    ? outOfScope()
    : problem(
        409,
        refusal.locked ? 'record_locked' : 'conflict',
        'Not possible in the present state of this record',
        refusal.fields,
      );
const conflict = (field: string, code: string) => refused({ fields: { [field]: code } });

/* ------------------------------------------------- Sending the same twice */

/** One fixed form of a request: keys in order and words trimmed, so only the meaning counts. */
function canonical(value: unknown): unknown {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  return Object.entries(value)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => [key, canonical(item)]);
}

/** What was asked for, where and with which words. A saved print never changes afterwards. */
const printOf = (request: Request, body: unknown) =>
  JSON.stringify([new URL(request.url).pathname, canonical(body)]);

/** The record an earlier request with this key led to, or a refusal when it said something else. */
function sentBefore(data: Dataset, session: Session, key: string, print: string) {
  const sent = data.disciplineRequests.find((row) => row.key === key);
  if (!sent) return undefined;
  return sent.byId === session.user.id && sent.print === print
    ? sent.recordId
    : conflict('submissionKey', 'used_for_other_content');
}

const remember = (data: Dataset, session: Session, key: string, print: string, recordId: string) =>
  data.disciplineRequests.push({ key, byId: session.user.id, print, recordId });

/* --------------------------------------------------------------- Commands */

interface Command {
  version: number;
  submissionKey: string;
}

interface Work<Body> {
  data: Dataset;
  session: Session;
  row: DisciplineCaseRow;
  body: Body;
  params: Record<string, string>;
}

const caseAudit = (
  { data, session, row }: Pick<Work<unknown>, 'data' | 'session' | 'row'>,
  entry: Omit<Parameters<typeof audit>[2], 'resourceId' | 'resourceName'>,
) => audit(data, session, { ...entry, resourceId: row.id, resourceName: plain(row.reference) });

/**
 * One change of one case. The order never varies: may this person see it, was it sent before, may
 * they do this, is it possible now, did somebody else change it, and only then the words.
 */
function command<Body extends Command>(
  path: string,
  permission: Permission,
  shape: Record<string, Check>,
  refusal: (work: Work<Body>) => Refusal | Response | null,
  run: (work: Work<Body>) => Response | void,
) {
  return http.post(url(`/discipline/cases/:caseId/${path}`), async (info) => {
    const context = await open(info, permission, scoped);
    if (context instanceof Response) return context;
    const print = printOf(
      info.request,
      await info.request
        .clone()
        .json()
        .catch(() => null),
    );
    const body = await bodyAs<Body>(info.request, shape);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const row = data.disciplineCases.find((item) => item.id === info.params.caseId);
      if (!row || !seesCase(data, session, row)) return missing();
      const before = sentBefore(data, session, body.submissionKey, print);
      if (before instanceof Response) return before;
      if (before) return HttpResponse.json(caseView(data, session, row));
      const work = { data, session, row, body, params: info.params as Record<string, string> };
      const no = refusal(work);
      if (no) return no instanceof Response ? no : refused(no);
      if (row.version !== body.version) return stale();
      const wrong = run(work);
      if (wrong) return wrong;
      remember(data, session, body.submissionKey, print, row.id);
      return HttpResponse.json(caseView(data, session, row));
    });
  });
}

const may =
  (action: Parameters<typeof refusalOf>[3]) =>
  ({ data, session, row }: Work<unknown>) =>
    refusalOf(data, session, row, action);

const words = (en: string, bn: string): LocalizedText => ({ en, bn });

/* ------------------------------------------------------------- Lists */

const states = ['open', 'resolved'];
const levels = ['1', '2', '3', '4'];

function filtersOf(request: Request, choices: Record<string, readonly string[]>, days: string[]) {
  const params = queryOf(request);
  const fields: Fields = {};
  for (const [key, values] of Object.entries(choices)) {
    const value = params.get(key);
    if (value !== null && !values.includes(value)) fields[key] = 'malformed';
  }
  for (const key of days) {
    const value = params.get(key);
    if (value !== null && !isCalendarDay(value)) fields[key] = 'malformed';
  }
  for (const key of ['page', 'pageSize']) {
    const value = params.get(key);
    if (value !== null && !/^[1-9]\d{0,5}$/.test(value)) fields[key] = 'number';
  }
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

const places = ['yearId', 'campusId', 'shiftId', 'classId', 'sectionId'] as const;
type Place = Partial<Record<(typeof places)[number], string | null>>;

/** Narrows down what the caller already reaches. A filter never widens it. */
function inPlace(data: Dataset, sectionId: string, place: Place) {
  const section = sectionBy(data, sectionId)!;
  return places.every((key) => {
    const wanted = place[key];
    return !wanted || (key === 'sectionId' ? section.id : section[key]) === wanted;
  });
}
const placeIn = (request: Request): Place =>
  Object.fromEntries(places.map((key) => [key, queryOf(request).get(key)]));

const urgency = (data: Dataset, session: Session, row: DisciplineCaseRow) =>
  `${row.state === 'open' ? 0 : 1}${waitsFor(data, session, row) ? 0 : 1}`;

const matches = (data: Dataset, row: DisciplineCaseRow, search: string) => {
  const student = studentRef(data, row.studentId, row.roll);
  return [row.reference, student.name.en, student.name.bn, student.institutionalId]
    .join(' ')
    .toLowerCase()
    .includes(search.toLowerCase());
};

const seen = (data: Dataset, session: Session) =>
  data.disciplineCases.filter((row) => seesCase(data, session, row));

/* ------------------------------------------------------------ Reporting */

/** Lessons of the caller on a date, also one they only cover. */
const ownLessonsOn = (data: Dataset, session: Session, sectionId: string, day: string) =>
  factsOn(data, day).filter(
    (facts) =>
      facts.sectionId === sectionId &&
      !facts.gone &&
      !facts.paused &&
      reachesLesson(data, session, 'discipline.report', facts),
  );

function coursesOf(data: Dataset, session: Session): DisciplineCourse[] {
  const found = new Map<string, DisciplineCourse>();
  const add = (sectionId: string, subjectId: string | null) => {
    const section = sectionBy(data, sectionId)!;
    if (section.status !== 'active' || yearClosed(data, section.yearId)) return;
    if (data.years.find((year) => year.id === section.yearId)?.status !== 'active') return;
    found.set(`${sectionId} ${subjectId}`, {
      section: sectionRef(data, sectionId),
      subject: subjectId ? subjectRef(data, subjectId) : null,
    });
  };
  for (const section of data.sections) {
    if (worksIn(data, session, 'discipline.report', { sectionId: section.id, subjectId: null })) {
      add(section.id, null);
    }
  }
  for (const { scope } of session.membership?.assignments ?? []) {
    if (scope.kind === 'subject') for (const id of scope.sectionIds) add(id, scope.subjectId);
  }
  for (const { subjectId, teachers } of data.mappings) {
    for (const { sectionId, teacherId } of teachers) {
      if (
        teacherId === session.user.id &&
        worksIn(data, session, 'discipline.report', { sectionId, subjectId })
      ) {
        add(sectionId, subjectId);
      }
    }
  }
  for (const facts of factsOn(data, today())) {
    if (facts.substitute && facts.teacherId === session.user.id && !facts.gone) {
      add(facts.sectionId, facts.subjectId);
    }
  }
  return [...found.values()].sort((a, b) =>
    a.section.name.en.localeCompare(b.section.name.en, 'en', { numeric: true }),
  );
}

/** Who can look at the work later: the teachers of this course and the class teacher. */
function reviewersOf(
  data: Dataset,
  session: Session,
  sectionId: string,
  subjectId: string | null,
): DisciplineReviewer[] {
  const people = new Set<string>();
  const course = { sectionId, subjectId };
  if (worksIn(data, session, 'discipline.verify', course)) people.add(session.user.id);
  for (const row of data.mappings) {
    if (row.subjectId !== subjectId || row.status !== 'active') continue;
    for (const item of row.teachers) if (item.sectionId === sectionId) people.add(item.teacherId);
  }
  for (const row of data.assignments) {
    if (row.role !== 'class_teacher' || row.revokedAt || row.scope.kind !== 'sections') continue;
    if (!row.scope.sectionIds.includes(sectionId)) continue;
    const member = data.members.find((item) => item.id === row.memberId);
    if (member?.status === 'active') people.add(member.userId);
  }
  return [...people].map((id) => {
    const lessons = upcomingLessons(
      data,
      sectionId,
      (lesson) => lesson.entry.teacherId === id && isAhead(lesson),
      3,
    );
    return {
      person: personRef(data, id),
      subject: lessons[0] ? subjectRef(data, lessons[0].entry.subjectId) : null,
      lessons: lessons.map((lesson) => lessonView(data, lesson)),
    };
  });
}

type TaskWords = Pick<
  CorrectiveTaskCommand,
  'instructions' | 'dueOn' | 'reviewerId' | 'reviewLessonId'
>;

/** Checks corrective work against the routine, or gives the lesson its review belongs to. */
function plannedReview(
  data: Dataset,
  session: Session,
  { sectionId, subjectId }: { sectionId: string; subjectId: string | null },
  task: Pick<TaskWords, 'dueOn' | 'reviewLessonId'> & { reviewerId?: string },
  at = '',
): { fields: Fields; lesson: PlannedLesson | null } {
  const fields: Fields = {};
  const reviewers = reviewersOf(data, session, sectionId, subjectId);
  const chosen = reviewers.find(({ person }) => person.id === task.reviewerId);
  if (task.reviewerId !== undefined && !chosen) fields[`${at}reviewerId`] = 'not_offered';
  if (task.dueOn < today()) fields[`${at}dueOn`] = 'past';
  else if (task.dueOn > addDays(today(), 60)) fields[`${at}dueOn`] = 'too_far';
  if (task.reviewLessonId === null) return { fields, lesson: null };
  const lesson = findLesson(data, task.reviewLessonId);
  if (!lesson || lesson.section.id !== sectionId || lesson.paused || !isAhead(lesson)) {
    fields[`${at}reviewLessonId`] = 'not_offered';
    return { fields, lesson: null };
  }
  if (chosen && lesson.entry.teacherId !== chosen.person.id) {
    fields[`${at}reviewLessonId`] = 'not_offered';
  } else if (lesson.date < task.dueOn) fields[`${at}reviewLessonId`] = 'before_due';
  return {
    fields,
    lesson: { id: lesson.id, date: lesson.date, subjectId: lesson.entry.subjectId },
  };
}

function assign(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  task: TaskWords,
  lesson: PlannedLesson | null,
) {
  row.tasks.push({
    id: nextId(data, 'tsk'),
    version: 1,
    level: row.level,
    instructions: task.instructions.trim(),
    assignedById: session.user.id,
    assignedAt: clock.now,
    dueOn: task.dueOn,
    reviewerId: task.reviewerId,
    lesson,
    status: 'open',
    moved: false,
    deferrals: 0,
    verifications: [],
  });
  addEvent(data, session, row, 'task_assigned', {
    reason: task.instructions,
    changes: [{ field: 'due', before: null, after: task.dueOn }],
  });
  if (task.reviewerId !== session.user.id) {
    tell(
      data,
      words(
        'You were asked to review corrective work',
        'সংশোধনমূলক কাজ দেখার দায়িত্ব আপনাকে দেওয়া হয়েছে',
      ),
      {
        caseId: row.id,
        personId: task.reviewerId,
      },
    );
  }
}

const reporting = [
  http.get(url('/discipline/courses'), async (info) => {
    const context = await open(info, 'discipline.report', scoped);
    if (context instanceof Response) return context;
    return HttpResponse.json(context.empty ? [] : coursesOf(context.read(), context.session));
  }),

  // Whoever assigns work later needs the same reviewers as the person who reports.
  http.get(url('/discipline/courses/:sectionId'), async (info) => {
    const context = await open(info, 'discipline.view', scoped);
    if (context instanceof Response) return context;
    const params = queryOf(info.request);
    const date = params.get('date');
    const subjectId = params.get('subjectId') || null;
    if (!isCalendarDay(date)) return fieldsProblem({ date: date ? 'malformed' : 'required' });
    const data = context.read();
    const { session } = context;
    const sectionId = String(info.params.sectionId);
    if (!sectionBy(data, sectionId)) return missing();
    const own = ownLessonsOn(data, session, sectionId, date);
    const works = (['discipline.report', 'discipline.assign_tasks'] as const).some((permission) =>
      worksIn(data, session, permission, { sectionId, subjectId }),
    );
    // A substitute sees the students on the day of the cover, and on no other.
    if (!works && !own.some((facts) => facts.subjectId === subjectId)) return missing();
    if (date > today()) return fieldsProblem({ date: 'future' });
    const begun = lessonsOn(data, date).filter(
      (lesson) =>
        lesson.section.id === sectionId &&
        !lesson.paused &&
        (!subjectId || lesson.entry.subjectId === subjectId) &&
        `${date}T${lesson.period.startsAt}` <= clock.now.slice(0, 16) &&
        (works || own.some((facts) => facts.id === lesson.id)),
    );
    const { warnings } = rulesOn(data);
    return HttpResponse.json({
      section: sectionRef(data, sectionId),
      subject: subjectId ? subjectRef(data, subjectId) : null,
      date,
      students: rosterOn(data, sectionId, date).map((row) =>
        studentRef(data, row.studentId, row.roll),
      ),
      lessons: begun.map((lesson) => lessonView(data, lesson)),
      reviewers: reviewersOf(data, session, sectionId, subjectId),
      reviewByLatest: addDays(today(), warnings?.levels[0]?.reviewWithinDays ?? 0),
    });
  }),

  http.post(url('/discipline/incidents'), async (info) => {
    const context = await open(info, 'discipline.report', scoped);
    if (context instanceof Response) return context;
    const print = printOf(
      info.request,
      await info.request
        .clone()
        .json()
        .catch(() => null),
    );
    const body = await bodyAs<IncidentInput>(info.request, shapes.incident);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const before = sentBefore(data, session, body.submissionKey, print);
      if (before instanceof Response) return before;
      if (before) {
        const row = data.disciplineCases.find((item) => item.id === before);
        if (!row || !seesCase(data, session, row)) return missing();
        return HttpResponse.json(caseView(data, session, row), { status: 201 });
      }
      const { sectionId, subjectId, occurredOn } = body;
      const section = sectionBy(data, sectionId);
      if (!section) return missing();
      const facts = body.lessonId ? findFacts(data, body.lessonId) : undefined;
      const inLesson =
        facts?.sectionId === sectionId &&
        facts.subjectId === subjectId &&
        reachesLesson(data, session, 'discipline.report', facts);
      // To anyone without a part in this class it does not exist.
      if (!inLesson && !worksIn(data, session, 'discipline.report', { sectionId, subjectId })) {
        return missing();
      }
      if (yearClosed(data, section.yearId)) {
        return refused({ locked: true, fields: { case: 'year_closed' } });
      }
      const { warnings } = rulesOn(data);
      if (!warnings) return conflict('case', 'no_rules');
      if (body.task && !can(session, 'discipline.assign_tasks')) return outOfScope();

      const fields: Fields = {};
      const year = data.years.find((item) => item.id === section.yearId)!;
      if (occurredOn > today()) fields.occurredOn = 'future';
      // A year can still be active after its last day, so its dates count and not only its state.
      else if (occurredOn < year.startsOn || occurredOn > year.endsOn) {
        fields.occurredOn = 'outside_year';
      }
      const place = rosterOn(data, sectionId, occurredOn).find(
        (item) => item.studentId === body.studentId,
      );
      if (!place) fields.studentId = 'not_in_section';
      if (body.lessonId) {
        const begun = facts && `${facts.date}T${facts.startsAt}` <= clock.now.slice(0, 16);
        if (
          !facts ||
          facts.gone ||
          facts.sectionId !== sectionId ||
          (subjectId !== null && facts.subjectId !== subjectId) ||
          facts.date !== occurredOn
        ) {
          fields.lessonId = 'not_offered';
        } else if (facts.paused) fields.lessonId = 'lesson_cancelled';
        else if (!begun) fields.lessonId = 'lesson_not_begun';
      }
      if (body.reviewBy < today()) fields.reviewBy = 'past';
      else if (body.reviewBy > addDays(today(), warnings.levels[0]!.reviewWithinDays)) {
        fields.reviewBy = 'too_far';
      }
      const review = body.task
        ? plannedReview(data, session, { sectionId, subjectId }, body.task, 'task.')
        : { fields: {}, lesson: null };
      Object.assign(fields, review.fields);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      const description = body.description.trim();
      const twice = data.disciplineCases.some(
        ({ studentId, incident }) =>
          studentId === body.studentId &&
          incident.reportedById === session.user.id &&
          incident.occurredOn === occurredOn &&
          incident.lessonId === body.lessonId &&
          incident.category === body.category &&
          incident.description === description,
      );
      if (twice) return conflict('description', 'already_reported');

      const row: DisciplineCaseRow = {
        id: nextId(data, 'dcs'),
        version: 0,
        reference: `DC-${occurredOn.slice(0, 4)}-${String(data.disciplineCases.length + 1).padStart(4, '0')}`,
        studentId: body.studentId,
        enrollmentId: place!.id,
        roll: place!.roll,
        sectionId,
        incident: {
          id: nextId(data, 'inc'),
          occurredOn,
          subjectId,
          lessonId: body.lessonId,
          lesson: facts
            ? {
                en: `${subjectRef(data, facts.subjectId).name.en}, ${facts.period.en}`,
                bn: `${subjectRef(data, facts.subjectId).name.bn}, ${facts.period.bn}`,
              }
            : null,
          category: body.category,
          description,
          evidence: body.evidence && {
            kind: body.evidence.kind,
            reference: body.evidence.reference.trim(),
            note: body.evidence.note.trim(),
          },
          reportedById: session.user.id,
          reportedAt: clock.now,
        },
        state: 'open',
        level: 1,
        reviewBy: body.reviewBy,
        tasks: [],
        interventions: [],
        contacts: [],
        meetings: [],
        resolutions: [],
        corrections: [],
        events: [],
      };
      data.disciplineCases.push(row);
      addEvent(data, session, row, 'incident_reported', {
        changes: [{ field: 'level', before: null, after: '1' }],
      });
      if (body.task) assign(data, session, row, body.task, review.lesson);
      caseAudit({ data, session, row }, { action: 'created', resource: 'discipline_case' });
      remember(data, session, body.submissionKey, print, row.id);
      return HttpResponse.json(caseView(data, session, row), { status: 201 });
    });
  }),
];

/* ---------------------------------------------------------------- Reading */

const reading = [
  http.get(url('/discipline/overview'), async (info) => {
    const context = await open(info, 'discipline.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const { session } = context;
    const { warnings, sample } = rulesOn(data);
    const rows = context.empty ? [] : seen(data, session);
    const reviews = context.empty
      ? 0
      : data.disciplineCases.filter((row) =>
          row.tasks.some((task) => verificationRefusal(data, session, row, task) === null),
        ).length;
    const running = rows.filter((row) => row.state === 'open');
    return HttpResponse.json({
      today: today(),
      warnings,
      sample,
      mayReport: warnings !== null && coursesOf(data, session).length > 0,
      counts: {
        mine: running.filter((row) => row.incident.reportedById === session.user.id).length,
        waiting: running.filter((row) => waitsFor(data, session, row)).length,
        reviews,
        followUp: running.filter((row) => eligibility(row, warnings) !== null).length,
        meetings: running.filter(
          (row) => seesAll(data, session, row) && row.meetings.some(isOpenMeeting),
        ).length,
        resolved: rows.filter((row) => row.state === 'resolved').length,
      },
    });
  }),

  http.get(url('/discipline/cases'), async (info) => {
    const context = await open(info, 'discipline.view', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(
      info.request,
      { view: ['mine', 'waiting', 'follow_up', 'resolved'], state: states, level: levels },
      ['from', 'to'],
    );
    if (wrong) return wrong;
    const data = context.read();
    const { session } = context;
    const params = queryOf(info.request);
    const { warnings } = rulesOn(data);
    const [view, state, level] = ['view', 'state', 'level'].map((key) => params.get(key));
    const [from, to] = [params.get('from'), params.get('to')];
    const search = params.get('search')?.trim() ?? '';
    const rows = (context.empty ? [] : seen(data, session))
      .filter(
        (row) =>
          (view !== 'mine' || row.incident.reportedById === session.user.id) &&
          (view !== 'waiting' || waitsFor(data, session, row)) &&
          (view !== 'follow_up' || eligibility(row, warnings) !== null) &&
          (view !== 'resolved' || row.state === 'resolved') &&
          (!state || row.state === state) &&
          (!level || row.level === Number(level)) &&
          (!from || row.incident.occurredOn >= from) &&
          (!to || row.incident.occurredOn <= to) &&
          inPlace(data, row.sectionId, placeIn(info.request)) &&
          (!search || matches(data, row, search)),
      )
      .sort(
        (a, b) =>
          urgency(data, session, a).localeCompare(urgency(data, session, b)) ||
          (a.state === 'open'
            ? a.reviewBy.localeCompare(b.reviewBy)
            : b.resolutions.at(-1)!.at.localeCompare(a.resolutions.at(-1)!.at)) ||
          a.id.localeCompare(b.id),
      );
    const page = paginate(rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => caseSummary(data, session, row)),
    });
  }),

  http.get(url('/discipline/cases/:caseId'), async (info) => {
    const context = await open(info, 'discipline.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = data.disciplineCases.find((item) => item.id === info.params.caseId);
    if (!row || !seesCase(data, context.session, row)) return missing();
    return HttpResponse.json(caseView(data, context.session, row));
  }),

  http.get(url('/discipline/tasks'), async (info) => {
    const context = await open(info, 'discipline.verify', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(
      info.request,
      {
        state: [
          'assigned',
          'awaiting_review',
          'verified_completed',
          'verified_incomplete',
          'rescheduled',
          'cancelled',
        ],
      },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const { session } = context;
    const params = queryOf(info.request);
    const [lessonId, state] = [params.get('lessonId'), params.get('state')];
    const items = (context.empty ? [] : data.disciplineCases)
      .flatMap((row) => row.tasks.map((task) => ({ row, task })))
      .map((item) => ({ ...item, review: reviewLessonOf(data, item.row, item.task) }))
      .filter(
        ({ row, task, review }) =>
          (!lessonId || (review.lesson?.id === lessonId && row.state === 'open')) &&
          (state ? taskState(data, row, task) === state : task.status === 'open') &&
          reviewsTask(data, session, row, task, review.lesson),
      )
      .sort(
        (a, b) =>
          (a.review.lesson?.date ?? a.task.dueOn).localeCompare(
            b.review.lesson?.date ?? b.task.dueOn,
          ) || a.task.id.localeCompare(b.task.id),
      );
    const page = paginate(items, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map(({ row, task }) => taskItem(data, session, row, task)),
    });
  }),

  http.get(url('/discipline/meetings'), async (info) => {
    const context = await open(info, 'discipline.meetings', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(
      info.request,
      {
        status: ['requested', 'scheduled', 'confirmed', 'completed', 'not_attended', 'cancelled'],
      },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const { session } = context;
    const status = queryOf(info.request).get('status');
    const rows = (context.empty ? [] : seen(data, session))
      .filter((row) => seesAll(data, session, row))
      .flatMap((row) => row.meetings.map((meeting) => ({ row, meeting })))
      .filter(({ meeting }) => !status || meeting.status === status)
      .sort(
        (a, b) =>
          Number(isOpenMeeting(b.meeting)) - Number(isOpenMeeting(a.meeting)) ||
          (a.meeting.date ?? '').localeCompare(b.meeting.date ?? ''),
      );
    const page = paginate(rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map(({ row, meeting }) => ({
        meeting: meetingView(data, session, row, meeting),
        caseId: row.id,
        student: studentRef(data, row.studentId, row.roll),
        section: sectionRef(data, row.sectionId),
      })),
    });
  }),

  http.get(url('/students/:studentId/discipline'), async (info) => {
    const context = await open(info, 'discipline.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const { session } = context;
    const student = data.students.find((item) => item.id === info.params.studentId);
    const all = data.disciplineCases.filter((row) => row.studentId === student?.id);
    const rows = all.filter((row) => seesCase(data, session, row));
    if (
      !student ||
      (rows.length === 0 && !reachesStudent(data, session, 'students.view', student))
    ) {
      return missing();
    }
    const shown = context.empty ? [] : rows;
    return HttpResponse.json({
      warning: warningOf(shown, data),
      open: shown.filter((row) => row.state === 'open').length,
      resolved: shown.filter((row) => row.state === 'resolved').length,
      cases: shown
        .map((row) => caseSummary(data, session, row))
        .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
    });
  }),
];

/* ------------------------------------------------------------------ Tasks */

const findTask = ({ row, params }: Work<unknown>) =>
  row.tasks.find((task) => task.id === params.taskId);

const tasks = [
  command<CorrectiveTaskCommand>(
    'tasks',
    'discipline.assign_tasks',
    shapes.task,
    may('assignTask'),
    ({ data, session, row, body }) => {
      const course = { sectionId: row.sectionId, subjectId: row.incident.subjectId };
      const { fields, lesson } = plannedReview(data, session, course, body);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      assign(data, session, row, body, lesson);
      caseAudit({ data, session, row }, { action: 'assigned', resource: 'discipline_task' });
    },
  ),

  command<TaskChangeInput>(
    'tasks/:taskId/change',
    'discipline.assign_tasks',
    shapes.taskChange,
    (work) => {
      const task = findTask(work);
      return task ? taskChangeRefusal(work.data, work.session, work.row, task) : missing();
    },
    (work) => {
      const { data, session, row, body } = work;
      const task = findTask(work)!;
      if (body.change === 'cancel') {
        task.status = 'cancelled';
        task.version += 1;
        addEvent(data, session, row, 'task_cancelled', { reason: body.reason });
        return caseAudit(work, { action: 'status_changed', resource: 'discipline_task' });
      }
      if (!body.dueOn) return fieldsProblem({ dueOn: 'required' });
      const course = { sectionId: row.sectionId, subjectId: row.incident.subjectId };
      const { fields, lesson } = plannedReview(data, session, course, {
        dueOn: body.dueOn,
        reviewLessonId: body.reviewLessonId,
      });
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const before = task.dueOn;
      Object.assign(task, { dueOn: body.dueOn, lesson, moved: true, version: task.version + 1 });
      addEvent(data, session, row, 'task_rescheduled', {
        reason: body.reason,
        changes: [{ field: 'due', before, after: body.dueOn }],
      });
      caseAudit(work, { action: 'updated', resource: 'discipline_task' });
    },
  ),

  http.post(url('/discipline/tasks/:taskId/verification'), async (info) => {
    const context = await open(info, 'discipline.verify', scoped);
    if (context instanceof Response) return context;
    const print = printOf(
      info.request,
      await info.request
        .clone()
        .json()
        .catch(() => null),
    );
    const body = await bodyAs<TaskVerificationInput>(info.request, shapes.verification);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const row = data.disciplineCases.find((item) =>
        item.tasks.some((task) => task.id === info.params.taskId),
      );
      const task = row?.tasks.find((item) => item.id === info.params.taskId);
      if (!row || !task) return missing();
      const reviews = reviewsTask(data, session, row, task);
      if (!reviews && !seesCase(data, session, row)) return missing();
      const before = sentBefore(data, session, body.submissionKey, print);
      if (before instanceof Response) return before;
      if (before) return HttpResponse.json(taskItem(data, session, row, task));
      const no = verificationRefusal(data, session, row, task);
      if (no) return refused(no);
      if (task.version !== body.version) return stale();
      const note = body.note.trim();
      if (body.result !== 'completed' && !note) return fieldsProblem({ note: 'required' });
      const { lesson } = reviewLessonOf(data, row, task);
      if (body.result === 'deferred') {
        if (task.deferrals >= rulesOn(data).warnings!.mostDeferrals) {
          return conflict('task', 'no_deferral');
        }
        deferTask(data, row, task);
      } else task.status = body.result;
      task.version += 1;
      task.verifications.push({
        result: body.result,
        note,
        byId: session.user.id,
        at: clock.now,
        lessonId: lesson?.id ?? null,
      });
      addEvent(data, session, row, 'task_verified', {
        reason: note,
        changes: [{ field: 'result', before: null, after: body.result }],
      });
      caseAudit({ data, session, row }, { action: 'verified', resource: 'discipline_task' });
      if (body.result === 'incomplete') {
        tell(
          data,
          words('A case can move to your review', 'একটি কেস এখন আপনার পর্যালোচনায় নেওয়া যাবে'),
          {
            caseId: row.id,
            level: Math.min(4, row.level + 1),
            byId: session.user.id,
          },
        );
      }
      remember(data, session, body.submissionKey, print, row.id);
      return HttpResponse.json(taskItem(data, session, row, task));
    });
  }),
];

/** A review that was put off belongs to the next lesson, or to the next day without one. */
function deferTask(data: Dataset, row: DisciplineCaseRow, task: CorrectiveTaskRow) {
  const { lesson } = reviewLessonOf(data, row, task);
  const from = addDays(today(), 1);
  const [next] = lesson
    ? upcomingLessons(
        data,
        row.sectionId,
        (item) => item.entry.subjectId === lesson.entry.subjectId,
        1,
        from,
      )
    : [];
  task.deferrals += 1;
  task.moved = true;
  task.lesson = next ? { id: next.id, date: next.date, subjectId: next.entry.subjectId } : null;
  if (!next) task.dueOn = from;
}

/* ------------------------------------------------------------------ Cases */

/** A deadline of the present level: today at the earliest, and no later than the policy allows. */
function deadlineProblem(data: Dataset, row: DisciplineCaseRow, day: string, field: string) {
  const { reviewWithinDays } = rulesOn(data).warnings!.levels[row.level - 1]!;
  if (day < today()) return fieldsProblem({ [field]: 'past' });
  return day > addDays(today(), reviewWithinDays) ? fieldsProblem({ [field]: 'too_far' }) : null;
}

const lately = (day: string, field: string) => {
  if (day < today()) return fieldsProblem({ [field]: 'past' });
  return day > addDays(today(), 60) ? fieldsProblem({ [field]: 'too_far' }) : null;
};

const cases = [
  command<CaseReviewInput>(
    'reviews',
    'discipline.assign_tasks',
    shapes.review,
    may('review'),
    ({ data, session, row, body }) => {
      const wrong = deadlineProblem(data, row, body.reviewBy, 'reviewBy');
      if (wrong) return wrong;
      const before = row.reviewBy;
      row.reviewBy = body.reviewBy;
      addEvent(data, session, row, 'reviewed', {
        reason: body.note,
        changes: before === body.reviewBy ? [] : [{ field: 'due', before, after: body.reviewBy }],
      });
      caseAudit({ data, session, row }, { action: 'updated', resource: 'discipline_case' });
    },
  ),

  command<InterventionInput>(
    'interventions',
    'discipline.manage',
    shapes.intervention,
    may('intervene'),
    ({ data, session, row, body }) => {
      const wrong = lately(body.followUpOn, 'followUpOn');
      if (wrong) return wrong;
      row.interventions.push({
        id: nextId(data, 'spt'),
        level: row.level,
        kind: body.kind,
        plan: body.plan.trim(),
        followUpOn: body.followUpOn,
        outcome: 'ongoing',
        note: '',
        startedById: session.user.id,
        startedAt: clock.now,
        closedAt: null,
      });
      addEvent(data, session, row, 'intervention_started', { reason: body.plan });
      caseAudit({ data, session, row }, { action: 'updated', resource: 'discipline_case' });
    },
  ),

  command<InterventionOutcomeInput>(
    'interventions/:interventionId/outcome',
    'discipline.manage',
    shapes.interventionOutcome,
    (work) => {
      const item = work.row.interventions.find(({ id }) => id === work.params.interventionId);
      if (!item) return missing();
      return (
        may('intervene')(work) ??
        (item.outcome === 'ongoing' ? null : { fields: { intervention: 'already_closed' } })
      );
    },
    ({ data, session, row, body, params }) => {
      const item = row.interventions.find(({ id }) => id === params.interventionId)!;
      item.outcome = body.outcome;
      item.note = body.note.trim();
      item.closedAt = clock.now;
      addEvent(data, session, row, 'intervention_closed', {
        reason: body.note,
        changes: [{ field: 'result', before: 'ongoing', after: body.outcome }],
      });
      caseAudit({ data, session, row }, { action: 'updated', resource: 'discipline_case' });
    },
  ),

  command<EscalationInput>(
    'escalations',
    'discipline.escalate',
    shapes.escalation,
    ({ data, session, row, body }) => escalationRefusal(data, session, row, body.toLevel),
    ({ data, session, row, body }) => {
      const before = row.level;
      const override = body.toLevel > before + 1;
      row.level = body.toLevel;
      row.reviewBy = addDays(
        today(),
        rulesOn(data).warnings!.levels[row.level - 1]!.reviewWithinDays,
      );
      const changes = [
        { field: 'level' as const, before: String(before), after: String(row.level) },
      ];
      addEvent(data, session, row, 'escalated', { reason: body.reason, changes, override });
      tell(data, words('A case needs your review', 'একটি কেস আপনার পর্যালোচনার অপেক্ষায়'), {
        caseId: row.id,
        level: row.level,
        byId: session.user.id,
      });
      caseAudit(
        { data, session, row },
        {
          action: 'decided',
          resource: 'discipline_case',
          changes: changes.map((item) => ({
            field: 'level',
            before: plain(item.before),
            after: plain(item.after),
          })),
          reason: body.reason,
        },
      );
    },
  ),

  command<ResolutionInput>(
    'resolution',
    'discipline.resolve',
    shapes.resolution,
    may('resolve'),
    ({ data, session, row, body }) => {
      // Work nobody has to look at any more does not wait for a review.
      for (const task of row.tasks) if (task.status === 'open') task.status = 'cancelled';
      row.state = 'resolved';
      row.resolutions.push({
        outcome: body.outcome,
        reason: body.reason.trim(),
        level: row.level,
        policyRevision: rulesOn(data).revision,
        byId: session.user.id,
        at: clock.now,
        reopened: null,
      });
      addEvent(data, session, row, 'resolved', {
        reason: body.reason,
        changes: [
          { field: 'state', before: 'open', after: 'resolved' },
          { field: 'result', before: null, after: body.outcome },
        ],
      });
      tell(
        data,
        words('A case you reported was resolved', 'আপনার জানানো একটি কেসের নিষ্পত্তি হয়েছে'),
        {
          caseId: row.id,
          personId: row.incident.reportedById,
        },
      );
      caseAudit(
        { data, session, row },
        {
          action: 'decided',
          resource: 'discipline_case',
          changes: [{ field: 'status', before: plain('open'), after: plain('resolved') }],
          reason: body.reason,
        },
      );
    },
  ),

  command<CaseReasonInput>(
    'reopening',
    'discipline.resolve',
    shapes.reason,
    may('reopen'),
    ({ data, session, row, body }) => {
      row.state = 'open';
      row.reviewBy = addDays(
        today(),
        rulesOn(data).warnings!.levels[row.level - 1]!.reviewWithinDays,
      );
      row.resolutions.at(-1)!.reopened = {
        reason: body.reason.trim(),
        byId: session.user.id,
        at: clock.now,
      };
      addEvent(data, session, row, 'reopened', {
        reason: body.reason,
        changes: [{ field: 'state', before: 'resolved', after: 'open' }],
      });
      caseAudit(
        { data, session, row },
        { action: 'restored', resource: 'discipline_case', reason: body.reason },
      );
    },
  ),

  command<IncidentCorrectionInput>(
    'corrections',
    'discipline.report',
    shapes.correction,
    ({ data, session, row }) => correctionRefusal(data, session, row),
    ({ data, session, row, body }) => {
      const before = wordsOf(row);
      const after = { category: body.category, description: body.description.trim() };
      if (JSON.stringify(before) === JSON.stringify(after)) {
        return fieldsProblem({ description: 'unchanged' });
      }
      row.corrections.push({
        id: nextId(data, 'cor'),
        status: 'requested',
        reason: body.reason.trim(),
        before,
        after,
        requestedById: session.user.id,
        requestedAt: clock.now,
        decidedById: null,
        decidedAt: null,
        note: '',
      });
      addEvent(data, session, row, 'correction_requested', { reason: body.reason });
      caseAudit({ data, session, row }, { action: 'submitted', resource: 'discipline_case' });
    },
  ),

  command<CorrectionDecisionInput>(
    'corrections/:correctionId/decision',
    'discipline.manage',
    shapes.correctionDecision,
    ({ data, session, row, params }) => {
      const item = row.corrections.find(({ id }) => id === params.correctionId);
      return item ? correctionDecisionRefusal(data, session, row, item) : missing();
    },
    ({ data, session, row, body, params }) => {
      const item = row.corrections.find(({ id }) => id === params.correctionId)!;
      if (body.decision === 'rejected' && !body.note.trim()) {
        return fieldsProblem({ note: 'required' });
      }
      Object.assign(item, {
        status: body.decision,
        note: body.note.trim(),
        decidedById: session.user.id,
        decidedAt: clock.now,
      });
      const { before, after } = item;
      addEvent(data, session, row, 'correction_decided', {
        reason: body.note,
        changes: [
          { field: 'result', before: 'requested', after: body.decision },
          ...(body.decision === 'approved'
            ? (['category', 'description'] as const)
                .filter((field) => before[field] !== after[field])
                .map((field) => ({ field, before: before[field], after: after[field] }))
            : []),
        ],
      });
      caseAudit(
        { data, session, row },
        { action: 'decided', resource: 'discipline_case', reason: body.note },
      );
    },
  ),
];

/* -------------------------------------------------------------- Guardians */

const findMeeting = ({ row, params }: Work<unknown>) =>
  row.meetings.find((item) => item.id === params.meetingId);

const meetingRefusal = (work: Work<unknown>) => {
  const meeting = findMeeting(work);
  if (!meeting) return missing();
  return (
    may('decide_meeting')(work) ??
    (isOpenMeeting(meeting) ? null : { fields: { meeting: 'already_closed' } })
  );
};

const guardians = [
  command<GuardianContactInput>(
    'contacts',
    'discipline.meetings',
    shapes.contact,
    (work) => {
      const waiting = work.row.contacts.some(
        (item) =>
          item.kind === work.body.kind && item.answers.length === 0 && item.answerBy >= today(),
      );
      return may('contact')(work) ?? (waiting ? { fields: { contact: 'already_waiting' } } : null);
    },
    ({ data, session, row, body }) => {
      const days = rulesOn(data).warnings!.guardianAnswerWithinDays;
      if (body.answerBy < today()) return fieldsProblem({ answerBy: 'past' });
      if (body.answerBy > addDays(today(), days)) return fieldsProblem({ answerBy: 'too_far' });
      const toIds = [...guardiansOf(data, row.studentId)];
      row.contacts.push({
        id: nextId(data, 'gct'),
        kind: body.kind,
        message: body.message.trim(),
        answerBy: body.answerBy,
        sentById: session.user.id,
        sentAt: clock.now,
        toIds,
        answers: [],
      });
      addEvent(data, session, row, 'guardian_told', { reason: body.message });
      tellGuardians(
        data,
        row,
        words('The school sent you a message', 'স্কুল থেকে আপনার জন্য একটি বার্তা এসেছে'),
        toIds,
      );
      caseAudit({ data, session, row }, { action: 'submitted', resource: 'guardian_contact' });
    },
  ),

  command<MeetingRequestInput>(
    'meetings',
    'discipline.meetings',
    shapes.meeting,
    may('meet'),
    ({ data, session, row, body }) => {
      const invitedIds = [...guardiansOf(data, row.studentId)];
      row.meetings.push({
        id: nextId(data, 'mtg'),
        version: 1,
        status: 'requested',
        purpose: body.purpose.trim(),
        requestedById: session.user.id,
        requestedAt: clock.now,
        date: null,
        startsAt: null,
        endsAt: null,
        place: '',
        invitedIds,
        attendedIds: [],
        answer: '',
        outcome: '',
        internalNote: '',
        followUp: '',
      });
      addEvent(data, session, row, 'meeting_requested', { reason: body.purpose });
      tellGuardians(
        data,
        row,
        words('The school would like to meet you', 'স্কুল আপনার সঙ্গে একটি সভা করতে চায়'),
        invitedIds,
      );
      caseAudit({ data, session, row }, { action: 'created', resource: 'guardian_meeting' });
    },
  ),

  command<MeetingScheduleInput>(
    'meetings/:meetingId/schedule',
    'discipline.meetings',
    shapes.schedule,
    meetingRefusal,
    (work) => {
      const { data, session, row, body } = work;
      const meeting = findMeeting(work)!;
      const again = meeting.status !== 'requested';
      const fields: Fields = {};
      if (`${body.date}T${body.startsAt}` <= clock.now.slice(0, 16)) fields.date = 'past';
      else if (body.date > addDays(today(), 60)) fields.date = 'too_far';
      if (body.endsAt <= body.startsAt) fields.endsAt = 'time_range';
      if (again && !body.reason.trim()) fields.reason = 'required';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const time = (item: { date: string | null; startsAt: string | null }) =>
        item.date && `${item.date} ${item.startsAt}`;
      const before = time(meeting);
      Object.assign(meeting, {
        version: meeting.version + 1,
        status: 'scheduled',
        date: body.date,
        startsAt: body.startsAt,
        endsAt: body.endsAt,
        place: body.place.trim(),
        answer: '',
      });
      addEvent(data, session, row, again ? 'meeting_rescheduled' : 'meeting_scheduled', {
        reason: body.reason,
        changes: [{ field: 'time', before, after: time(meeting) }],
      });
      tellGuardians(
        data,
        row,
        again
          ? words('The time of a school meeting has changed', 'স্কুলের সভার সময় বদলেছে')
          : words('A school meeting has a time', 'স্কুলের সভার সময় ঠিক হয়েছে'),
        meeting.invitedIds,
      );
      caseAudit(work, { action: 'updated', resource: 'guardian_meeting' });
    },
  ),

  command<MeetingOutcomeInput>(
    'meetings/:meetingId/outcome',
    'discipline.meetings',
    shapes.meetingOutcome,
    (work) => {
      const no = meetingRefusal(work);
      if (no) return no;
      const { status, date } = findMeeting(work)!;
      if (status === 'requested') return { fields: { meeting: 'not_scheduled' } };
      return date! > today() ? { fields: { meeting: 'meeting_too_early' } } : null;
    },
    (work) => {
      const { data, session, row, body } = work;
      const meeting = findMeeting(work)!;
      const fields: Fields = {};
      if (body.attended && body.guardianIds.length === 0) fields.guardianIds = 'required';
      if (!body.attended && body.guardianIds.length > 0) fields.guardianIds = 'malformed';
      if (body.guardianIds.some((id) => !meeting.invitedIds.includes(id))) {
        fields.guardianIds = 'not_offered';
      }
      if (body.attended && !body.outcome.trim()) fields.outcome = 'required';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const status = body.attended ? 'completed' : 'not_attended';
      Object.assign(meeting, {
        version: meeting.version + 1,
        status,
        attendedIds: body.guardianIds,
        outcome: body.outcome.trim(),
        internalNote: body.internalNote.trim(),
        followUp: body.followUp.trim(),
      });
      addEvent(data, session, row, body.attended ? 'meeting_completed' : 'meeting_not_attended', {
        reason: body.outcome,
      });
      caseAudit(work, { action: 'status_changed', resource: 'guardian_meeting' });
    },
  ),

  command<CaseReasonInput>(
    'meetings/:meetingId/cancellation',
    'discipline.meetings',
    shapes.reason,
    meetingRefusal,
    (work) => {
      const { data, session, row, body } = work;
      const meeting = findMeeting(work)!;
      meeting.status = 'cancelled';
      meeting.version += 1;
      addEvent(data, session, row, 'meeting_cancelled', { reason: body.reason });
      tellGuardians(
        data,
        row,
        words('A school meeting was cancelled', 'স্কুলের একটি সভা বাতিল হয়েছে'),
        meeting.invitedIds,
      );
      caseAudit(work, {
        action: 'status_changed',
        resource: 'guardian_meeting',
        reason: body.reason,
      });
    },
  ),
];

/* -------------------------------------------------- Reports and clearance */

const rangeProblem = (from: unknown, to: unknown) => {
  if (!isCalendarDay(from)) return fieldsProblem({ from: from ? 'malformed' : 'required' });
  if (!isCalendarDay(to)) return fieldsProblem({ to: to ? 'malformed' : 'required' });
  return to < from || daysBetween(from, to).length > mostDays
    ? fieldsProblem({ to: 'range' })
    : null;
};

/** The state and level of a case are as of today; the period is about what happened. */
const reported = (
  data: Dataset,
  session: Session,
  permission: 'discipline.view' | 'discipline.export',
  { state, level, ...place }: Place & { state: string | null; level: number | null },
) =>
  seen(data, session).filter(
    (row) =>
      (permission === 'discipline.view' ||
        reachesCourse(session, permission, sectionBy(data, row.sectionId))) &&
      seesAll(data, session, row) &&
      (!state || row.state === state) &&
      (!level || row.level === level) &&
      inPlace(data, row.sectionId, place),
  );

function clearanceCommand<Body extends Command>(
  path: string,
  permission: 'discipline.clearance' | 'discipline.override',
  shape: Record<string, Check>,
  allowed: (view: ReturnType<typeof clearanceView>, body: Body) => boolean,
  kind: (body: Body) => ClearanceRow['events'][number]['kind'],
  reasonFrom: (body: Body) => string,
) {
  return http.post(url(`/discipline/clearance/:studentId/${path}`), async (info) => {
    const context = await open(info, permission, scoped);
    if (context instanceof Response) return context;
    const print = printOf(
      info.request,
      await info.request
        .clone()
        .json()
        .catch(() => null),
    );
    const body = await bodyAs<Body>(info.request, shape);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const studentId = String(info.params.studentId);
      if (
        !data.students.some((row) => row.id === studentId) ||
        !reachesClearance(data, session, studentId) ||
        !clearanceStudents(data).includes(studentId)
      ) {
        return missing();
      }
      const before = sentBefore(data, session, body.submissionKey, print);
      if (before instanceof Response) return before;
      const view = clearanceView(data, session, studentId);
      if (before) return HttpResponse.json(view);
      if (!allowed(view, body)) {
        // Told apart, so an authorized person learns that it is the rule or the state.
        const { warnings, sample } = rulesOn(data);
        const wants = kind(body);
        if (wants === 'restricted' && (!warnings?.allowRestriction || sample)) {
          return conflict('decision', 'policy_forbids_restriction');
        }
        const other = {
          review_started: view.state !== 'review_required',
          cleared: view.state !== 'decision_pending' && view.state !== 'restricted',
          restricted: view.state !== 'decision_pending',
          overridden: view.state === 'clear' || view.state === 'cleared_by_override',
        }[wants];
        return other ? conflict('state', 'wrong_state') : outOfScope();
      }
      if (view.version !== body.version) return stale();
      let row = data.clearances.find((item) => item.studentId === studentId);
      if (!row) data.clearances.push((row = { studentId, version: 0, basis: '', events: [] }));
      const reason = reasonFrom(body).trim();
      row.version += 1;
      row.basis = basisOf(data, studentId);
      row.events.push({
        kind: kind(body),
        at: clock.now,
        byId: session.user.id,
        reason,
        policyRevision: rulesOn(data).revision,
      });
      if (kind(body) === 'review_started') {
        const within = placeOfClearance(data, studentId)!;
        tell(
          data,
          words(
            'A clearance review waits for a decision',
            'একটি অনাপত্তি পর্যালোচনা সিদ্ধান্তের অপেক্ষায়',
          ),
          { permission: 'discipline.override', within },
          'discipline_clearance',
        );
      }
      audit(data, session, {
        action: 'decided',
        resource: 'clearance_review',
        resourceId: studentId,
        resourceName: plain(view.student.institutionalId),
        changes: [{ field: 'status', before: plain(view.state), after: plain(kind(body)) }],
        reason,
      });
      remember(data, session, body.submissionKey, print, studentId);
      return HttpResponse.json(clearanceView(data, session, studentId));
    });
  });
}

const reports = [
  http.get(url('/discipline/reports'), async (info) => {
    const context = await open(info, 'discipline.manage', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(info.request, { state: states, level: levels }, []);
    if (wrong) return wrong;
    const params = queryOf(info.request);
    const [from, to] = [params.get('from'), params.get('to')];
    const range = rangeProblem(from, to);
    if (range) return range;
    const data = context.read();
    const rows = context.empty
      ? []
      : reported(data, context.session, 'discipline.view', {
          ...placeIn(info.request),
          state: params.get('state'),
          level: Number(params.get('level')) || null,
        });
    return HttpResponse.json(disciplineReport(data, rows, { from: from!, to: to! }));
  }),

  http.post(url('/discipline/exports'), async (info) => {
    const context = await open(info, 'discipline.export', scoped);
    if (context instanceof Response) return context;
    const body = await bodyAs<DisciplineExportInput>(info.request, shapes.export);
    if (body instanceof Response) return body;
    const { from, to } = body;
    const range = rangeProblem(from, to);
    if (range) return range;
    const { session } = context;
    return context.change((data) => {
      const rows = reported(data, session, 'discipline.export', body).filter(
        ({ incident }) => incident.occurredOn >= from && incident.occurredOn <= to,
      );
      audit(data, session, {
        action: 'created',
        resource: 'discipline_export',
        resourceId: nextId(data, 'exp'),
        resourceName: plain(`${from} – ${to}`),
        changes: [{ field: 'count', before: null, after: plain(String(rows.length)) }],
      });
      return HttpResponse.json({
        from,
        to,
        rows: rows.map((row) => caseSummary(data, session, row)),
      });
    });
  }),

  http.get(url('/discipline/clearance'), async (info) => {
    const context = await open(info, 'discipline.clearance', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(
      info.request,
      {
        state: [
          'clear',
          'review_required',
          'decision_pending',
          'restricted',
          'cleared_by_override',
        ],
      },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const { session } = context;
    const params = queryOf(info.request);
    const search = params.get('search')?.trim().toLowerCase() ?? '';
    const order = ['decision_pending', 'review_required', 'restricted'];
    const rank = (state: string) => order.indexOf(state) + 1 || 9;
    const items = (context.empty ? [] : clearanceStudents(data))
      .filter(
        (studentId) =>
          reachesClearance(data, session, studentId) &&
          inPlace(data, placeOfClearance(data, studentId)!.id, placeIn(info.request)),
      )
      .map((studentId) => clearanceView(data, session, studentId))
      .filter(
        ({ state, student }) =>
          (!params.get('state') || state === params.get('state')) &&
          `${student.name.en} ${student.name.bn} ${student.institutionalId}`
            .toLowerCase()
            .includes(search),
      )
      .sort(
        (a, b) =>
          rank(a.state) - rank(b.state) || a.student.name.en.localeCompare(b.student.name.en),
      );
    return HttpResponse.json(paginate(items, info.request));
  }),

  clearanceCommand<ClearanceReasonInput>(
    'review',
    'discipline.clearance',
    shapes.reason,
    (view) => view.may.review,
    () => 'review_started',
    (body) => body.reason,
  ),
  clearanceCommand<ClearanceDecisionInput>(
    'decision',
    'discipline.clearance',
    shapes.clearanceDecision,
    (view, body) => (body.decision === 'clear' ? view.may.clear : view.may.restrict),
    (body) => (body.decision === 'clear' ? 'cleared' : 'restricted'),
    (body) => body.reason,
  ),
  clearanceCommand<ClearanceReasonInput>(
    'override',
    'discipline.override',
    shapes.reason,
    (view) => view.may.override,
    () => 'overridden',
    (body) => body.reason,
  ),
];

export const disciplineHandlers = [
  ...reading,
  ...reporting,
  ...tasks,
  ...cases,
  ...guardians,
  ...reports,
];
