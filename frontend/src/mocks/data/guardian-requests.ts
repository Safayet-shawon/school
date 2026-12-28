import type {
  GuardianRequest,
  GuardianRequestStatus,
  LocalizedText,
  Session,
  StaffGuardianRequest,
} from '@/api/types';
import { clock } from '../clock';
import { actorName } from './names';
import { guardiansOf } from './registers';
import { sectionRef } from './schedule';
import { mainEnrollment, reachesStudent, sectionOf, studentName } from './students';
import type { Dataset, GuardianRequestRow } from './types';

const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

/** A request somebody still has to deal with. A second one about the same thing is not needed. */
export const isOpenRequest = ({ status }: Pick<GuardianRequestRow, 'status'>) =>
  status === 'submitted' || status === 'in_progress' || status === 'scheduled';

/** Steps that lead on from each state. An answer never brings back what is finished. */
export const nextStates: Record<GuardianRequestStatus, readonly GuardianRequestStatus[]> = {
  submitted: ['in_progress', 'scheduled', 'closed', 'declined'],
  in_progress: ['scheduled', 'closed', 'declined'],
  scheduled: ['scheduled', 'closed'],
  closed: [],
  declined: [],
  withdrawn: [],
};

const childOf = (data: Dataset, studentId: string) =>
  data.students.find((row) => row.id === studentId)!;

export function requestView(data: Dataset, row: GuardianRequestRow): GuardianRequest {
  const { id, version, kind, topic, status, message, preferredOn, preferredTime } = row;
  return {
    id,
    version,
    kind,
    topic,
    status,
    child: { id: row.studentId, name: studentName(data, childOf(data, row.studentId)) },
    message,
    preferredOn,
    preferredTime,
    sentAt: row.sentAt,
    appointment: row.appointment,
    // Who answered is a matter of the school. The guardian reads what was decided.
    history: row.history.map(({ at, status, note }) => ({ at, status, note })),
    mayWithdraw: status === 'submitted' || status === 'in_progress',
  };
}

export function staffRequestView(
  data: Dataset,
  session: Session,
  row: GuardianRequestRow,
): StaffGuardianRequest {
  const main = mainEnrollment(data, row.studentId);
  return {
    ...requestView(data, row),
    guardian: { id: row.byId, name: actorName(data, row.byId) },
    section: main && sectionRef(data, main.sectionId).name,
    mayAnswer:
      nextStates[row.status].length > 0 &&
      reachesStudent(data, session, 'guardians.manage', childOf(data, row.studentId)),
  };
}

export const reachesRequest = (data: Dataset, session: Session, row: GuardianRequestRow) =>
  reachesStudent(data, session, 'guardians.manage', childOf(data, row.studentId));

/** Tells the office that something waits. Neither the child nor the matter is in the text. */
export function tellOffice(data: Dataset, row: GuardianRequestRow) {
  const main = mainEnrollment(data, row.studentId);
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'guardian_request',
    title:
      row.kind === 'appointment'
        ? { en: 'A guardian asks for an appointment', bn: 'একজন অভিভাবক সাক্ষাতের সময় চেয়েছেন' }
        : { en: 'A guardian sent a complaint', bn: 'একজন অভিভাবক অভিযোগ পাঠিয়েছেন' },
    at: clock.now,
    target: 'guardian_links',
    to: { permission: 'guardians.manage', ...(main ? { within: sectionOf(data, main) } : {}) },
  });
}

const answers: Partial<Record<GuardianRequestStatus, LocalizedText>> = {
  in_progress: { en: 'The school is looking into your request', bn: 'স্কুল আপনার অনুরোধ দেখছে' },
  scheduled: { en: 'Your appointment has a time', bn: 'আপনার সাক্ষাতের সময় ঠিক হয়েছে' },
  closed: { en: 'The school answered your request', bn: 'স্কুল আপনার অনুরোধের উত্তর দিয়েছে' },
  declined: { en: 'The school answered your request', bn: 'স্কুল আপনার অনুরোধের উত্তর দিয়েছে' },
};

export function tellRequester(data: Dataset, row: GuardianRequestRow) {
  if (!guardiansOf(data, row.studentId).has(row.byId)) return;
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'guardian_request',
    title: answers[row.status]!,
    at: clock.now,
    target: 'own_requests',
    to: { childId: row.studentId, guardianId: row.byId },
  });
}
