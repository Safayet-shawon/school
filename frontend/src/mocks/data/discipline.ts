import type {
  CaseEventKind,
  CaseStatus,
  CorrectiveTask,
  CorrectiveTaskState,
  DisciplineCase,
  DisciplineCaseSummary,
  EscalationReason,
  GuardianContact,
  GuardianMeeting,
  IncidentWords,
  LocalizedText,
  NamedRef,
  RoleId,
  Session,
  StudentWarning,
  WarningPolicy,
} from '@/api/types';
import { can, canEverywhere } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { addDays, daysBetween } from '@/shared/school-time';
import { clock, today } from '../clock';
import { yearClosed } from './links';
import { openRoles, roleIsOpen } from './modules';
import { actorName } from './names';
import { currentPolicy } from './policies';
import {
  assignmentEnded,
  findFacts,
  guardiansOf,
  plannedFor,
  reachesLesson,
  studentRef,
} from './registers';
import {
  findLesson,
  lessonOver,
  lessonsOn,
  lessonView,
  personRef,
  reachesCourse,
  sectionBy,
  sectionRef,
  subjectRef,
  type DatedLesson,
  type PlanningPermission,
} from './schedule';
import { shiftRef } from './students';
import type {
  CaseEventRow,
  CorrectiveTaskRow,
  Dataset,
  DisciplineCaseRow,
  GuardianContactRow,
  GuardianMeetingRow,
  IncidentCorrectionRow,
} from './types';

type DisciplinePermission = Extract<PlanningPermission, `discipline.${string}`>;
type Course = { sectionId: string; subjectId: string | null };

const lastOf = <T>(rows: readonly T[]) => rows.at(-1);
const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

/**
 * The rules of today. A deadline is written down when it is set, so a later revision never moves
 * one; who may decide, and what a case still needs, always follows the revision in force.
 */
export function rulesOn(data: Dataset, day = today()) {
  const row = currentPolicy(data, 'discipline', day);
  return {
    revision: row.revision,
    sample: row.demonstration,
    counted: row.discipline!,
    warnings: row.discipline!.warnings ?? null,
  };
}

/* ---------------------------------------------------------------- Lessons */

/** Exams and the winter holidays can lie between two lessons. */
const lookAhead = 45;

/**
 * The next lessons of a section, from the published routine and the calendar: weekends, holidays,
 * examinations and replaced routines are all left out because no lesson takes place then.
 */
export function upcomingLessons(
  data: Dataset,
  sectionId: string,
  keeps: (lesson: DatedLesson) => boolean,
  most: number,
  from = today(),
) {
  const found: DatedLesson[] = [];
  for (const day of daysBetween(from, addDays(from, lookAhead))) {
    for (const lesson of lessonsOn(data, day)) {
      if (lesson.section.id !== sectionId || lesson.paused || !keeps(lesson)) continue;
      found.push(lesson);
      if (found.length === most) return found;
    }
  }
  return found;
}

export const isAhead = ({ date, period }: DatedLesson) =>
  !lessonOver({ date, endsAt: period.endsAt });

/** The lesson a review belongs to now. When the planned one is gone, the next one counts. */
export function reviewLessonOf(
  data: Dataset,
  row: DisciplineCaseRow,
  { lesson }: CorrectiveTaskRow,
): { lesson: DatedLesson | null; moved: boolean } {
  if (!lesson) return { lesson: null, moved: false };
  const planned = findLesson(data, lesson.id);
  if (planned && !planned.paused) return { lesson: planned, moved: false };
  const [next] = upcomingLessons(
    data,
    row.sectionId,
    (item) => item.entry.subjectId === lesson.subjectId,
    1,
    lesson.date,
  );
  return { lesson: next ?? null, moved: true };
}

/** A review can be recorded from the day of its lesson, or of the deadline without a lesson. */
export const reviewDayOf = (task: CorrectiveTaskRow, lesson: DatedLesson | null) =>
  lesson?.date ?? task.dueOn;

export function taskState(
  data: Dataset,
  row: DisciplineCaseRow,
  task: CorrectiveTaskRow,
): CorrectiveTaskState {
  if (task.status === 'completed') return 'verified_completed';
  if (task.status === 'incomplete') return 'verified_incomplete';
  if (task.status === 'cancelled') return 'cancelled';
  if (reviewDayOf(task, reviewLessonOf(data, row, task).lesson) <= today()) {
    return 'awaiting_review';
  }
  return task.moved ? 'rescheduled' : 'assigned';
}

/* ----------------------------------------------------------------- Access */

/** Holds a right in a course through a role, or through the subject plan that names them. */
export function worksIn(
  data: Dataset,
  session: Session,
  permission: DisciplinePermission,
  { sectionId, subjectId }: Course,
) {
  if (reachesCourse(session, permission, sectionBy(data, sectionId), subjectId ?? undefined)) {
    return true;
  }
  return (
    subjectId !== null &&
    can(session, permission) &&
    plannedFor(data, session, { sectionId, subjectId })
  );
}

const courseOf = ({ sectionId, incident }: DisciplineCaseRow): Course => ({
  sectionId,
  subjectId: incident.subjectId,
});

/** A report stays readable for who wrote it, unless their part in the class was taken away. */
function ownReport(data: Dataset, session: Session, row: DisciplineCaseRow) {
  const { incident, sectionId } = row;
  if (incident.reportedById !== session.user.id || !can(session, 'discipline.view')) return false;
  const facts = incident.lessonId ? findFacts(data, incident.lessonId) : undefined;
  // A substitute has no other tie to the class, so the cover itself has to stand.
  return facts?.substitute
    ? facts.teacherId === session.user.id
    : incident.subjectId !== null &&
        !assignmentEnded(data, session, { sectionId, subjectId: incident.subjectId }) &&
        plannedFor(data, session, { sectionId, subjectId: incident.subjectId });
}

export const seesCase = (data: Dataset, session: Session, row: DisciplineCaseRow) =>
  worksIn(data, session, 'discipline.view', courseOf(row)) || ownReport(data, session, row);

/** Follows the whole section, so notes and guardian matters are part of the work. */
export const seesAll = (data: Dataset, session: Session, row: DisciplineCaseRow) =>
  reachesCourse(session, 'discipline.manage', sectionBy(data, row.sectionId));

/** Holds one of these roles over this very place. A role elsewhere counts for nothing here. */
export function actsAs(data: Dataset, session: Session, roles: readonly RoleId[], course: Course) {
  const section = sectionBy(data, course.sectionId)!;
  const { subjectId } = course;
  return (
    openRoles(data, session).some(
      ({ role, scope }) =>
        roles.includes(role) && reachesSection(scope, section, subjectId ?? undefined),
    ) ||
    (subjectId !== null &&
      roles.includes('subject_teacher') &&
      plannedFor(data, session, { sectionId: section.id, subjectId }))
  );
}

export const handlesLevel = (
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  rules: WarningPolicy,
  level: number,
) => {
  const roles = rules.levels[level - 1]?.handledBy;
  return roles !== undefined && actsAs(data, session, roles, courseOf(row));
};

export type Refusal =
  /** Outside what this person may do here. */
  | { scope: true }
  /** Not possible in the present state. Says why, by field. */
  | { locked?: boolean; fields: Record<string, string> };

const outside: Refusal = { scope: true };
const because = (field: string, code: string): Refusal => ({ fields: { [field]: code } });
const locked = (code: string): Refusal => ({ locked: true, fields: { case: code } });

type Action =
  | 'assignTask'
  | 'review'
  | 'intervene'
  | 'contact'
  | 'meet'
  | 'resolve'
  | 'reopen'
  | 'decide_meeting';

const permissionOf: Record<Action, DisciplinePermission> = {
  assignTask: 'discipline.assign_tasks',
  review: 'discipline.assign_tasks',
  intervene: 'discipline.manage',
  contact: 'discipline.meetings',
  meet: 'discipline.meetings',
  decide_meeting: 'discipline.meetings',
  resolve: 'discipline.resolve',
  reopen: 'discipline.resolve',
};

/** Support goes on beside the level that decides, so earlier levels from the second on keep it. */
const support: ReadonlySet<Action> = new Set(['intervene', 'contact', 'meet', 'decide_meeting']);

/**
 * Why somebody cannot do this now, or nothing. The buttons and the requests ask the very same
 * question, so a page never offers what the API refuses.
 */
export function refusalOf(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  action: Action,
): Refusal | null {
  const { warnings } = rulesOn(data);
  if (!worksIn(data, session, permissionOf[action], courseOf(row))) return outside;
  if (!warnings) return because('case', 'no_rules');
  const levels = support.has(action)
    ? [row.level, ...[2, 3, 4].filter((level) => level < row.level)]
    : [row.level];
  if (!levels.some((level) => handlesLevel(data, session, row, warnings, level))) return outside;
  if (yearClosed(data, sectionBy(data, row.sectionId)!.yearId)) return locked('year_closed');
  if (action === 'reopen') return row.state === 'resolved' ? null : because('case', 'not_resolved');
  if (row.state === 'resolved') return locked('resolved');

  const waitingMeeting = row.meetings.some((item) => isOpenMeeting(item));
  switch (action) {
    case 'contact':
      if (row.level < warnings.informGuardianFromLevel) return because('contact', 'level_too_low');
      return guardiansOf(data, row.studentId).size === 0 ? because('guardian', 'nobody') : null;
    case 'meet':
      if (row.level < warnings.informGuardianFromLevel) return because('meeting', 'level_too_low');
      if (guardiansOf(data, row.studentId).size === 0) return because('guardian', 'nobody');
      return waitingMeeting ? because('meeting', 'already_open') : null;
    case 'assignTask':
      return row.tasks.some((task) => task.status === 'open')
        ? because('task', 'still_open')
        : null;
    case 'resolve':
      if (warnings.requireVerification && row.tasks.some((task) => task.status === 'open')) {
        return because('task', 'not_verified');
      }
      // Support from an earlier level counts as well: somebody has to say how it ended.
      if (row.interventions.some((item) => item.outcome === 'ongoing')) {
        return because('intervention', 'still_open');
      }
      return waitingMeeting ? because('meeting', 'still_open') : null;
    default:
      return null;
  }
}

export const isOpenMeeting = ({ status }: GuardianMeetingRow) =>
  status === 'requested' || status === 'scheduled' || status === 'confirmed';

/** Why the policy lets a case move up. Work nobody reviewed, or a silent guardian, is no reason. */
export function eligibility(
  row: DisciplineCaseRow,
  rules: WarningPolicy | null,
): EscalationReason | null {
  if (!rules || row.state !== 'open' || row.level >= 4) return null;
  const here = <T extends { level: number }>(rows: readonly T[]) =>
    lastOf(rows.filter((item) => item.level === row.level));
  const task = here(row.tasks.filter((item) => item.status !== 'cancelled'));
  if (rules.escalateWhenIncomplete && task?.status === 'incomplete') return 'work_incomplete';
  if (rules.escalateWhenNotImproved && here(row.interventions)?.outcome === 'not_improved') {
    return 'support_not_enough';
  }
  return rules.escalateWhenOverdue && row.reviewBy < today() ? 'review_overdue' : null;
}

export function escalationRefusal(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  toLevel: number,
): Refusal | null {
  const { warnings } = rulesOn(data);
  if (!worksIn(data, session, 'discipline.escalate', courseOf(row))) return outside;
  if (!warnings) return because('case', 'no_rules');
  const skips = toLevel > row.level + 1;
  // The next level may take a case over as well, so one that waits too long never gets stuck.
  const mayMove = [row.level, row.level + 1].some((level) =>
    handlesLevel(data, session, row, warnings, level),
  );
  if (skips ? !mayOverride(data, session, row, warnings) : !mayMove) return outside;
  if (yearClosed(data, sectionBy(data, row.sectionId)!.yearId)) return locked('year_closed');
  if (row.state === 'resolved') return locked('resolved');
  if (toLevel <= row.level) return because('toLevel', 'already_there');
  if (skips) return warnings.allowSkipping ? null : because('toLevel', 'no_skipping');
  return eligibility(row, warnings) ? null : because('toLevel', 'not_eligible');
}

/** The right alone is not enough: the policy also has to name one of the person's roles. */
export const mayOverride = (
  data: Dataset,
  session: Session,
  course: { sectionId: string },
  rules: WarningPolicy,
) =>
  canEverywhere(session, 'discipline.override') &&
  actsAs(data, session, rules.overrideBy, { sectionId: course.sectionId, subjectId: null });

const correctionRules = (data: Dataset) => currentPolicy(data, 'corrections', today()).corrections!;

const yearLocks = (data: Dataset, row: DisciplineCaseRow) =>
  yearClosed(data, sectionBy(data, row.sectionId)!.yearId) &&
  !correctionRules(data).allowInClosedYear;

/** The same policy that guards registers and marks: who may ask, and for how long. */
export function correctionRefusal(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
): Refusal | null {
  const rules = correctionRules(data);
  if (
    !worksIn(data, session, 'discipline.report', courseOf(row)) ||
    !actsAs(data, session, rules.requestedBy, courseOf(row))
  ) {
    return outside;
  }
  if (yearLocks(data, row)) return locked('year_closed');
  if (addDays(row.incident.reportedAt.slice(0, 10), rules.windowDays) < today()) {
    return because('correction', 'window');
  }
  return row.corrections.some((item) => item.status === 'requested')
    ? because('correction', 'correction_waiting')
    : null;
}

export function correctionDecisionRefusal(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  correction: IncidentCorrectionRow,
): Refusal | null {
  if (
    !seesAll(data, session, row) ||
    !actsAs(data, session, correctionRules(data).approvedBy, courseOf(row))
  ) {
    return outside;
  }
  if (correction.status !== 'requested') return because('correction', 'decided');
  // Two people for every change of an official record.
  if (correction.requestedById === session.user.id) return because('correction', 'own_request');
  return yearLocks(data, row) ? locked('year_closed') : null;
}

/* ------------------------------------------------------------------ Tasks */

/** Somebody who may review this work, whether or not its lesson has come. */
export function reviewsTask(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  task: CorrectiveTaskRow,
  lesson = reviewLessonOf(data, row, task).lesson,
) {
  if (!can(session, 'discipline.verify')) return false;
  const facts = lesson ? findFacts(data, lesson.id) : undefined;
  if (
    facts?.teacherId === session.user.id &&
    reachesLesson(data, session, 'discipline.verify', facts)
  ) {
    return true;
  }
  const subjectId = task.lesson?.subjectId ?? row.incident.subjectId;
  if (
    task.reviewerId === session.user.id &&
    worksIn(data, session, 'discipline.verify', { sectionId: row.sectionId, subjectId })
  ) {
    return true;
  }
  const { warnings } = rulesOn(data);
  return (
    warnings !== null &&
    reachesCourse(session, 'discipline.verify', sectionBy(data, row.sectionId)) &&
    [task.level, row.level].some((level) => handlesLevel(data, session, row, warnings, level))
  );
}

export function verificationRefusal(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  task: CorrectiveTaskRow,
): Refusal | null {
  if (!reviewsTask(data, session, row, task)) return outside;
  if (yearClosed(data, sectionBy(data, row.sectionId)!.yearId)) return locked('year_closed');
  if (row.state === 'resolved') return locked('resolved');
  if (task.status !== 'open') return because('task', 'already_reviewed');
  return taskState(data, row, task) === 'awaiting_review'
    ? null
    : because('task', 'review_too_early');
}

/** Whoever assigned the work, or handles the case now, may move or cancel it. */
export function taskChangeRefusal(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  task: CorrectiveTaskRow,
): Refusal | null {
  const { warnings } = rulesOn(data);
  if (!worksIn(data, session, 'discipline.assign_tasks', courseOf(row))) return outside;
  if (!warnings) return because('case', 'no_rules');
  if (
    task.assignedById !== session.user.id &&
    !handlesLevel(data, session, row, warnings, row.level)
  ) {
    return outside;
  }
  if (yearClosed(data, sectionBy(data, row.sectionId)!.yearId)) return locked('year_closed');
  if (row.state === 'resolved') return locked('resolved');
  return task.status === 'open' ? null : because('task', 'already_reviewed');
}

export function taskView(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  task: CorrectiveTaskRow,
): CorrectiveTask {
  const { lesson, moved } = reviewLessonOf(data, row, task);
  const { warnings } = rulesOn(data);
  return {
    id: task.id,
    version: task.version,
    state: taskState(data, row, task),
    level: task.level,
    instructions: task.instructions,
    assignedBy: actorName(data, task.assignedById),
    assignedOn: task.assignedAt.slice(0, 10),
    dueOn: task.dueOn,
    reviewer: personRef(data, task.reviewerId),
    reviewLesson: lesson && lessonView(data, lesson),
    reviewOn: reviewDayOf(task, lesson),
    lessonMoved: moved && task.status === 'open',
    deferralsLeft: Math.max(0, (warnings?.mostDeferrals ?? 0) - task.deferrals),
    verifications: task.verifications.map(({ byId, result, note, at }) => ({
      result,
      note,
      at,
      by: actorName(data, byId),
    })),
    mayVerify: verificationRefusal(data, session, row, task) === null,
    mayChange: taskChangeRefusal(data, session, row, task) === null,
  };
}

export const taskItem = (
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  task: CorrectiveTaskRow,
) => ({
  task: taskView(data, session, row, task),
  student: studentRef(data, row.studentId, row.roll),
  section: sectionRef(data, row.sectionId),
  caseId: seesCase(data, session, row) ? row.id : null,
});

/* --------------------------------------------------------------- Warnings */

const lastResolution = (row: DisciplineCaseRow) => lastOf(row.resolutions);
const inError = (row: DisciplineCaseRow) =>
  row.state === 'resolved' && lastResolution(row)?.outcome === 'recorded_in_error';

/** The last day a resolved case still counts as an active warning. */
const warningEnds = (row: DisciplineCaseRow, rules: WarningPolicy) =>
  addDays(lastResolution(row)!.at.slice(0, 10), rules.warningEndsAfterDays);

export const isActive = (row: DisciplineCaseRow, rules: WarningPolicy) =>
  row.state === 'open' || (!inError(row) && warningEnds(row, rules) > today());

/**
 * The active warning of a student: the highest level among cases that still count. It is worked
 * out each time and never saved. The number of incidents is another figure and only ever grows.
 */
export function warningOf(rows: readonly DisciplineCaseRow[], data: Dataset): StudentWarning {
  const { warnings } = rulesOn(data);
  const active = warnings ? rows.filter((row) => isActive(row, warnings)) : [];
  const level = Math.max(0, ...active.map((row) => row.level));
  const running = active.length > 0 && active.every((row) => row.state === 'resolved');
  return {
    level,
    name: level > 0 ? warnings!.levels[level - 1]!.name : null,
    activeCases: active.length,
    incidents: rows.length,
    endsOn: running
      ? active.map((row) => warningEnds(row, warnings!)).sort((a, b) => b.localeCompare(a))[0]!
      : null,
  };
}

/** The counted steps of the policy, exactly as they worked before the levels came along. */
function guidanceFor(data: Dataset, rows: readonly DisciplineCaseRow[]) {
  const { countWithinDays, steps } = rulesOn(data).counted;
  const from = addDays(today(), -countWithinDays);
  const incidents = rows.filter((row) => row.incident.occurredOn >= from && !inError(row)).length;
  return {
    withinDays: countWithinDays,
    incidents,
    step: lastOf(steps.filter((step) => step.afterIncidents <= incidents))?.name ?? null,
  };
}

/* ------------------------------------------------------------------ Views */

export function wordsOf(row: DisciplineCaseRow): IncidentWords {
  const { category, description } = row.incident;
  return (
    lastOf(row.corrections.filter((item) => item.status === 'approved'))?.after ?? {
      category,
      description,
    }
  );
}

export const openTask = (row: DisciplineCaseRow) =>
  row.tasks.find((task) => task.status === 'open');

export function statusOf(data: Dataset, row: DisciplineCaseRow): CaseStatus {
  if (row.state === 'resolved') return 'resolved';
  const task = openTask(row);
  if (!task) return 'needs_decision';
  return taskState(data, row, task) === 'awaiting_review' ? 'review_due' : 'task_assigned';
}

/** Whether the next step is this person's: a review, a decision, or a case to take over. */
export function waitsFor(data: Dataset, session: Session, row: DisciplineCaseRow) {
  const { warnings } = rulesOn(data);
  if (!warnings || row.state === 'resolved') return false;
  const task = openTask(row);
  if (task && verificationRefusal(data, session, row, task) === null) return true;
  if (eligibility(row, warnings) && handlesLevel(data, session, row, warnings, row.level + 1)) {
    return true;
  }
  return (
    handlesLevel(data, session, row, warnings, row.level) &&
    (!task || row.reviewBy <= today()) &&
    refusalOf(data, session, row, 'review') === null
  );
}

const daysSince = (day: string, until: string) => Math.max(0, daysBetween(day, until).length - 1);

export function caseSummary(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
): DisciplineCaseSummary {
  const { incident } = row;
  const resolvedAt = row.state === 'resolved' ? lastResolution(row)!.at : null;
  return {
    id: row.id,
    version: row.version,
    reference: row.reference,
    student: studentRef(data, row.studentId, row.roll),
    section: sectionRef(data, row.sectionId),
    shift: shiftRef(data, sectionBy(data, row.sectionId)!.shiftId),
    subject: incident.subjectId ? subjectRef(data, incident.subjectId) : null,
    category: wordsOf(row).category,
    occurredOn: incident.occurredOn,
    openedAt: incident.reportedAt,
    reportedBy: personRef(data, incident.reportedById),
    state: row.state,
    status: statusOf(data, row),
    level: row.level,
    reviewBy: row.state === 'open' ? row.reviewBy : null,
    overdue: row.state === 'open' && row.reviewBy < today(),
    ageDays: daysSince(incident.reportedAt.slice(0, 10), resolvedAt?.slice(0, 10) ?? today()),
    mayMoveUp: eligibility(row, rulesOn(data).warnings),
    waitsForMe: waitsFor(data, session, row),
    resolvedAt,
  };
}

export function contactState(contact: GuardianContactRow): GuardianContact['state'] {
  if (contact.answers.length > 0) return 'acknowledged';
  return contact.answerBy < today() ? 'no_answer' : 'waiting';
}

export function meetingView(
  data: Dataset,
  session: Session,
  row: DisciplineCaseRow,
  meeting: GuardianMeetingRow,
): GuardianMeeting {
  const refs = (ids: readonly string[]): NamedRef[] => ids.map((id) => personRef(data, id));
  const { requestedById, invitedIds, attendedIds, ...rest } = meeting;
  const may = isOpenMeeting(meeting) && !refusalOf(data, session, row, 'decide_meeting');
  return {
    ...rest,
    requestedBy: actorName(data, requestedById),
    invited: refs(invitedIds),
    attended: refs(attendedIds),
    maySchedule: may,
    mayRecord: may && meeting.status !== 'requested' && meeting.date! <= today(),
    mayCancel: may,
  };
}

/** Steps every teacher of the case may read in full. The words of the others stay with the office. */
const plainKinds: ReadonlySet<CaseEventKind> = new Set([
  'incident_reported',
  'task_assigned',
  'task_verified',
  'task_rescheduled',
  'task_cancelled',
]);

export function caseView(data: Dataset, session: Session, row: DisciplineCaseRow): DisciplineCase {
  const rules = rulesOn(data);
  const me = session.user.id;
  const full = seesAll(data, session, row);
  const same = data.disciplineCases.filter(
    (item) => item.studentId === row.studentId && seesCase(data, session, item),
  );
  const may = (action: Action) => refusalOf(data, session, row, action) === null;
  const mayClose = may('intervene');
  return {
    summary: caseSummary(data, session, row),
    incident: {
      ...wordsOf(row),
      evidence: full || row.incident.reportedById === me ? row.incident.evidence : null,
      lesson: row.incident.lesson,
      recorded: { category: row.incident.category, description: row.incident.description },
    },
    warning: warningOf(same, data),
    guidance: guidanceFor(data, same),
    levels: rules.warnings?.levels ?? [],
    sample: rules.sample,
    policyRevision: rules.revision,
    limited: !full,
    tasks: row.tasks.map((task) => taskView(data, session, row, task)).reverse(),
    interventions: full
      ? row.interventions
          .map(({ startedById, ...item }) => ({
            ...item,
            startedBy: actorName(data, startedById),
            mayClose: mayClose && item.outcome === 'ongoing',
          }))
          .reverse()
      : [],
    contacts: full
      ? row.contacts
          .map((contact) => ({
            id: contact.id,
            kind: contact.kind,
            message: contact.message,
            sentBy: actorName(data, contact.sentById),
            sentAt: contact.sentAt,
            answerBy: contact.answerBy,
            state: contactState(contact),
            told: contact.toIds.length,
            acknowledgements: contact.answers.map(({ userId, at, note }) => ({
              name: actorName(data, userId),
              at,
              note,
            })),
          }))
          .reverse()
      : [],
    meetings: full
      ? row.meetings.map((meeting) => meetingView(data, session, row, meeting)).reverse()
      : [],
    resolutions: row.resolutions
      .map(({ byId, reopened, ...item }, index) => ({
        ...item,
        number: index + 1,
        reason: full || byId === me ? item.reason : '',
        by: actorName(data, byId),
        reopened: reopened && {
          reason: full || reopened.byId === me ? reopened.reason : '',
          at: reopened.at,
          by: actorName(data, reopened.byId),
        },
      }))
      .reverse(),
    corrections: row.corrections
      .map(({ requestedById, decidedById, ...item }) => ({
        ...item,
        requestedBy: actorName(data, requestedById),
        decidedBy: decidedById ? actorName(data, decidedById) : null,
        mayDecide:
          correctionDecisionRefusal(
            data,
            session,
            row,
            row.corrections.find(({ id }) => id === item.id)!,
          ) === null,
      }))
      .reverse(),
    timeline: row.events.map(({ byId, ...event }) => ({
      ...event,
      by: actorName(data, byId),
      reason: full || byId === me || plainKinds.has(event.kind) ? event.reason : '',
    })),
    guardians: full ? guardiansOf(data, row.studentId).size : 0,
    may: {
      assignTask: may('assignTask'),
      review: may('review'),
      intervene: mayClose,
      contact: may('contact'),
      meet: may('meet'),
      resolve: may('resolve'),
      reopen: may('reopen'),
      correct: correctionRefusal(data, session, row) === null,
      escalateTo: [2, 3, 4].filter(
        (level) => escalationRefusal(data, session, row, level) === null,
      ),
    },
  };
}

/* ---------------------------------------------------------------- Writing */

/** Adds one line to the history of a case, inside the same save as the change itself. */
export function addEvent(
  data: Dataset,
  session: Pick<Session, 'user'>,
  row: DisciplineCaseRow,
  kind: CaseEventKind,
  {
    reason = '',
    changes = [],
    override = false,
  }: Partial<Pick<CaseEventRow, 'reason' | 'changes' | 'override'>> = {},
) {
  row.version += 1;
  row.events.push({
    id: nextId(data, 'evt'),
    kind,
    at: clock.now,
    byId: session.user.id,
    level: row.level,
    reason: reason.trim(),
    override,
    changes,
  });
}

/** Notices inside the application never name a student: a phone lying open shows them to anyone. */
export function tell(
  data: Dataset,
  title: LocalizedText,
  to: Dataset['notifications'][number]['to'],
  target: Dataset['notifications'][number]['target'] = 'discipline',
) {
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'discipline',
    title,
    at: clock.now,
    target,
    to,
  });
}

export function tellGuardians(
  data: Dataset,
  row: DisciplineCaseRow,
  title: LocalizedText,
  userIds: readonly string[],
) {
  const now = guardiansOf(data, row.studentId);
  for (const guardianId of userIds.filter((id) => now.has(id))) {
    tell(data, title, { childId: row.studentId, guardianId }, 'school_messages');
  }
}

/** Whether a notice about a case still concerns this person. Asked again for every reading. */
export function hearsAbout(
  data: Dataset,
  session: Session,
  to: Dataset['notifications'][number]['to'],
) {
  if ('childId' in to) {
    return (
      to.guardianId === session.user.id &&
      roleIsOpen(data, 'guardian') &&
      guardiansOf(data, to.childId).has(session.user.id)
    );
  }
  const row = 'caseId' in to && data.disciplineCases.find((item) => item.id === to.caseId);
  if (!row) return false;
  if ('personId' in to) {
    if (to.personId !== session.user.id) return false;
    const task = openTask(row);
    return seesCase(data, session, row) || (task ? reviewsTask(data, session, row, task) : false);
  }
  const { warnings } = rulesOn(data);
  return (
    'level' in to &&
    to.byId !== session.user.id &&
    warnings !== null &&
    seesCase(data, session, row) &&
    handlesLevel(data, session, row, warnings, to.level)
  );
}
