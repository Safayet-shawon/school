import type {
  AdmissionCycle,
  Application,
  ApplicationAction,
  ApplicationStatus,
  ApplicationSummary,
  DecisionBlock,
  NextStep,
  Session,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { today } from '../clock';
import { admissionState, choicesOf, seatsOf } from '../rules/admissions';
import { actorName } from './names';
import { assignmentsInForce, grantsOf } from './sessions';
import {
  campusRef,
  classRef,
  documentsOf,
  documentView,
  groupRef,
  placeOfApplication,
  reachesPlace,
  reachesStudent,
  requiredDocuments,
  shiftRef,
  unverified,
  yearRef,
} from './students';
import type { ApplicationRow, CycleRow, Dataset } from './types';

export const cycleOf = (data: Dataset, row: ApplicationRow): CycleRow =>
  data.cycles.find((cycle) => cycle.id === row.cycleId)!;

export const seesApplication = (data: Dataset, session: Session, row: ApplicationRow) =>
  reachesPlace(session, 'admissions.view', placeOfApplication(data, row));

/** What still stands in the way of accepting. An exception needs a reason, and stays on record. */
export function blocksOf(data: Dataset, row: ApplicationRow): DecisionBlock[] {
  const cycle = cycleOf(data, row);
  const blocks: DecisionBlock[] = [];
  const open = unverified(
    requiredDocuments(data, { cycleId: cycle.id }),
    documentsOf(data, { applicationId: row.id }),
  );
  if (open.length > 0) blocks.push('documents_unverified');
  if (cycle.assessment && !row.assessments.some((item) => item.status === 'completed')) {
    blocks.push('assessment_unfinished');
  }
  if (seatsOf(data, cycle, row).available === 0) blocks.push('no_seats');
  return blocks;
}

function nextStepOf(data: Dataset, row: ApplicationRow): NextStep {
  switch (row.status) {
    case 'submitted':
      return 'start_review';
    case 'needs_information':
      return 'wait_for_family';
    case 'assessment_pending':
      return 'record_assessment';
    case 'accepted':
      return 'enroll';
    case 'waitlisted':
      return 'decide';
    case 'under_review': {
      const blocks = blocksOf(data, row);
      if (blocks.includes('documents_unverified')) return 'check_documents';
      return blocks.includes('assessment_unfinished') ? 'record_assessment' : 'decide';
    }
    default:
      return 'none';
  }
}

/**
 * Deciding needs two things together: the permission for this part of the school,
 * and that it comes from one of the roles this admission names.
 */
export function mayDecide(data: Dataset, session: Session, row: ApplicationRow): boolean {
  const memberId = session.membership?.id;
  if (!memberId) return false;
  const roles = cycleOf(data, row).decisionRoles;
  const named = assignmentsInForce(data, memberId, today()).filter((item) =>
    roles.includes(item.role),
  );
  return grantsOf(data, named).some(
    (grant) =>
      grant.permission === 'admissions.decide' &&
      reachesSection(grant.scope, placeOfApplication(data, row)),
  );
}

/** Documents are checked by someone who may review and may also see them. */
export const mayCheckDocuments = (data: Dataset, session: Session, row: ApplicationRow) =>
  reachesPlace(session, 'admissions.review', placeOfApplication(data, row)) &&
  reachesPlace(session, 'student_documents.view', placeOfApplication(data, row));

/** Documents can be checked from the first look until the student has been enrolled. */
export const checkable: readonly ApplicationStatus[] = [
  'under_review',
  'assessment_pending',
  'waitlisted',
  'accepted',
];
export const reopenable: readonly ApplicationStatus[] = ['accepted', 'waitlisted', 'rejected'];

/** What this person may do with this application now. The handlers check the same things again. */
function allowedFor(data: Dataset, session: Session, row: ApplicationRow): ApplicationAction[] {
  const place = placeOfApplication(data, row);
  const { status } = row;
  const { assessment, waitlist } = cycleOf(data, row);
  const actions: ApplicationAction[] = [];
  const add = (when: boolean, action: ApplicationAction) => {
    if (when) actions.push(action);
  };
  if (reachesPlace(session, 'admissions.review', place)) {
    add(status === 'submitted', 'start');
    add(status === 'under_review', 'ask');
    add(status === 'needs_information', 'resume');
    add(status === 'under_review' && assessment, 'schedule');
    add(status === 'assessment_pending', 'record_assessment');
    add(!['submitted', 'rejected', 'enrolled'].includes(status), 'correct');
  }
  add(checkable.includes(status) && mayCheckDocuments(data, session, row), 'check_documents');
  if (mayDecide(data, session, row)) {
    const waiting = status === 'under_review' || status === 'waitlisted';
    add(waiting, 'accept');
    add(status === 'under_review' && waitlist, 'waitlist');
    add(waiting, 'reject');
    add(reopenable.includes(status), 'reopen');
  }
  add(status === 'accepted' && reachesPlace(session, 'enrollments.manage', place), 'enroll');
  return actions;
}

export function applicationSummary(
  data: Dataset,
  session: Session,
  row: ApplicationRow,
): ApplicationSummary {
  const cycle = cycleOf(data, row);
  const required = requiredDocuments(data, { cycleId: cycle.id });
  const { id, version, reference, status, submittedAt } = row;
  const seesDocuments = reachesPlace(
    session,
    'student_documents.view',
    placeOfApplication(data, row),
  );
  return {
    id,
    version,
    reference,
    status,
    nextStep: nextStepOf(data, row),
    submittedAt,
    name: row.student.name,
    year: yearRef(data, cycle.yearId),
    class: classRef(data, row.classId),
    group: groupRef(data, row.groupId),
    shift: shiftRef(data, row.shiftId),
    campus: campusRef(data, row.campusId),
    documents: seesDocuments
      ? {
          required: required.length,
          verified:
            required.length -
            unverified(required, documentsOf(data, { applicationId: row.id })).length,
        }
      : null,
  };
}

/** The steps a family would hear about. No message is really sent. */
const toldAbout: readonly ApplicationStatus[] = [
  'submitted',
  'needs_information',
  'assessment_pending',
  'accepted',
  'waitlisted',
  'rejected',
  'enrolled',
];

export function applicationView(data: Dataset, session: Session, row: ApplicationRow): Application {
  const cycle = cycleOf(data, row);
  const place = placeOfApplication(data, row);
  const files = documentsOf(data, { applicationId: row.id });
  const seesDocuments = reachesPlace(session, 'student_documents.view', place);
  const student = data.students.find((item) => item.id === row.studentId);
  return {
    ...applicationSummary(data, session, row),
    cycle: { id: cycle.id, name: cycle.name },
    asks: { fields: cycle.fields, documents: cycle.documents },
    student: row.student,
    guardians: reachesPlace(session, 'guardians.view', place) ? row.guardians : null,
    files: seesDocuments ? files.map((file) => documentView(data, file)) : null,
    missingDocuments: seesDocuments
      ? requiredDocuments(data, { cycleId: cycle.id }).filter(
          (kind) => !files.some((file) => file.kind === kind && file.status !== 'rejected'),
        )
      : [],
    assessments: row.assessments.map(({ recordedById, ...rest }) => ({
      ...rest,
      recordedBy: recordedById ? actorName(data, recordedById) : null,
    })),
    request: row.request,
    answer: row.answer,
    events: row.events.map(({ actorId, ...rest }) => ({
      ...rest,
      actor: actorName(data, actorId),
    })),
    messages: row.events
      .filter(
        (event, index) => toldAbout.includes(event.to) && row.events[index - 1]?.to !== event.to,
      )
      .map(({ id, at, to }) => ({ id: `msg_${id}`, at, about: to, simulated: true })),
    seats: seatsOf(data, cycle, row),
    blocks: ['under_review', 'waitlisted'].includes(row.status) ? blocksOf(data, row) : [],
    allowed: allowedFor(data, session, row),
    studentId:
      student && reachesStudent(data, session, 'students.view', student) ? student.id : null,
  };
}

/** Seats only of the part of the school this person may see. */
export function cycleView(data: Dataset, session: Session, cycle: CycleRow): AdmissionCycle {
  const configures = can(session, 'admissions.configure');
  return {
    ...cycle,
    state: admissionState(cycle),
    applications: can(session, 'admissions.view')
      ? data.applications.filter(
          (row) => row.cycleId === cycle.id && seesApplication(data, session, row),
        ).length
      : null,
    seats: choicesOf(data, cycle)
      .filter(
        (choice) =>
          configures ||
          reachesPlace(session, 'admissions.view', { ...choice, yearId: cycle.yearId }),
      )
      .map((choice) => seatsOf(data, cycle, choice)),
  };
}
