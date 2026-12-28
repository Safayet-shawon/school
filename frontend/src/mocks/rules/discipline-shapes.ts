import { limits } from '@/shared/academic-planning/limits';
import {
  day,
  flag,
  id,
  list,
  nullable,
  oneOf,
  record,
  time,
  version,
  whole,
  words,
  type Check,
} from './shape';

const submissionKey: Check = (value, at, fields) => {
  if (value === undefined || value === null || value === '') fields[at] = 'required';
  else if (typeof value !== 'string' || value.length < 8) fields[at] = 'malformed';
  else if (value.length > 64) fields[at] = 'too_long';
};

export const categories = [
  'punctuality',
  'homework',
  'classroom_conduct',
  'respect_and_safety',
  'property',
  'device_use',
  'uniform',
  'other',
];

const reason = words(limits.reason, { required: true });
const note = words(limits.reason);
const command = { version, submissionKey };
const task = {
  instructions: words(limits.correctiveTask, { required: true }),
  dueOn: day,
  reviewerId: id,
  reviewLessonId: nullable(id),
};
const evidence = {
  kind: oneOf(['written_note', 'notebook_page', 'photo_on_file', 'witness_statement', 'other']),
  reference: words(limits.evidenceReference, { required: true }),
  note: words(limits.studentNote),
};

export const disciplineShapes = {
  incident: {
    submissionKey,
    studentId: id,
    sectionId: id,
    subjectId: nullable(id),
    lessonId: nullable(id),
    occurredOn: day,
    category: oneOf(categories),
    description: words(limits.incident, { required: true }),
    evidence: nullable(record(evidence)),
    reviewBy: day,
    task: nullable(record(task)),
  },
  task: { ...command, ...task },
  verification: { ...command, result: oneOf(['completed', 'incomplete', 'deferred']), note },
  taskChange: {
    ...command,
    change: oneOf(['reschedule', 'cancel']),
    dueOn: nullable(day),
    reviewLessonId: nullable(id),
    reason,
  },
  reason: { ...command, reason },
  review: { ...command, note: reason, reviewBy: day },
  intervention: {
    ...command,
    kind: oneOf([
      'counselling',
      'mentoring',
      'seating_change',
      'learning_support',
      'behaviour_plan',
      'other',
    ]),
    plan: reason,
    followUpOn: day,
  },
  interventionOutcome: {
    ...command,
    outcome: oneOf(['improved', 'partly_improved', 'not_improved']),
    note: reason,
  },
  escalation: { ...command, toLevel: whole(2, 4), reason },
  contact: {
    ...command,
    kind: oneOf(['information', 'contact_request']),
    message: reason,
    answerBy: day,
  },
  meeting: { ...command, purpose: reason },
  schedule: {
    ...command,
    date: day,
    startsAt: time,
    endsAt: time,
    place: words(limits.name, { required: true }),
    reason: note,
  },
  meetingOutcome: {
    ...command,
    attended: flag,
    guardianIds: list(id, { most: 10, tooMany: 'too_many', unique: true }),
    outcome: note,
    internalNote: note,
    followUp: note,
  },
  resolution: {
    ...command,
    outcome: oneOf(['improved', 'support_completed', 'no_further_action', 'recorded_in_error']),
    reason,
  },
  correction: {
    ...command,
    category: oneOf(categories),
    description: words(limits.incident, { required: true }),
    reason,
  },
  correctionDecision: { ...command, decision: oneOf(['approved', 'rejected']), note },
  clearanceDecision: { ...command, decision: oneOf(['clear', 'restrict']), reason },
  export: {
    from: day,
    to: day,
    state: nullable(oneOf(['open', 'resolved'])),
    level: nullable(whole(1, 4)),
    yearId: nullable(id),
    campusId: nullable(id),
    shiftId: nullable(id),
    classId: nullable(id),
    sectionId: nullable(id),
  },
  acknowledgement: { note },
  answer: { version, answer: oneOf(['confirmed', 'other_time']), note },
};
