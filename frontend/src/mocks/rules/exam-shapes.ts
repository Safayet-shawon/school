import { limits } from '@/shared/academic-planning/limits';
import {
  bothNames,
  day,
  flag,
  id,
  list,
  nullable,
  oneOf,
  optional,
  record,
  submissionKey,
  time,
  version,
  whole,
  words,
  type Check,
} from './shape';

/** A number that may have decimals. How many are allowed is up to the policy. */
const amount =
  (low: number, high: number, { above = false } = {}): Check =>
  (value, at, fields) => {
    const good =
      typeof value === 'number' &&
      Number.isFinite(value) &&
      (above ? value > low : value >= low) &&
      value <= high;
    if (!good) fields[at] = value === undefined || value === null ? 'required' : 'number';
  };

/** At least one, for lists that make no sense empty. */
const some =
  (check: Check): Check =>
  (value, at, fields) => {
    if (Array.isArray(value) && value.length === 0) fields[at] = 'required';
    else check(value, at, fields);
  };

const ids = (most: number) => list(id, { most, tooMany: 'too_many', unique: true });
const command = { version, submissionKey };
const reason = words(limits.reason, { required: true });
const note = words(limits.reason);

const component = {
  id,
  name: bothNames,
  kind: oneOf(['theory', 'mcq', 'practical', 'oral', 'assignment', 'other']),
  maxMarks: amount(0, 1000, { above: true }),
  passMarks: nullable(amount(0, 1000)),
  weight: whole(0, 100),
};

const examSubject = {
  id,
  subjectId: id,
  classId: id,
  sectionIds: some(ids(100)),
  optional: flag,
  weight: whole(1, 100),
  passPercent: nullable(whole(0, 100)),
  combine: oneOf(['marks', 'weights']),
  components: some(list(record(component), { most: 8, tooMany: 'too_many' })),
};

const exam = {
  name: bothNames,
  typeId: id,
  yearId: id,
  termId: nullable(id),
  gradingRevision: version,
  templateId: id,
  sectionIds: some(ids(100)),
  startsOn: day,
  endsOn: day,
  marksOpenOn: day,
  marksCloseOn: day,
  approvalsNeeded: whole(1, 2),
  invigilatorsPerRoom: whole(1, 6),
  subjects: some(list(record(examSubject), { most: 100, tooMany: 'too_many' })),
};

const session = {
  id,
  examSubjectId: id,
  componentIds: some(ids(8)),
  sectionIds: some(ids(100)),
  date: day,
  startsAt: time,
  endsAt: time,
  roomIds: ids(60),
};

const mark = {
  componentId: id,
  state: oneOf(['not_entered', 'present', 'absent', 'exempt']),
  marks: nullable(amount(0, 1000)),
};
const changedMark = {
  state: oneOf(['present', 'absent', 'exempt']),
  marks: nullable(amount(0, 1000)),
};

const rooms = list(record({ roomId: id, rows: whole(1, 40), columns: whole(1, 30) }), {
  most: 60,
  tooMany: 'too_many',
});
const seat = { studentId: id, roomId: id, row: whole(1, 40), column: whole(1, 30) };

const question = {
  subjectId: id,
  classId: id,
  chapterId: nullable(id),
  topic: words(limits.name, { required: true }),
  kind: oneOf(['mcq', 'short', 'descriptive', 'creative', 'practical']),
  marks: amount(0, 100, { above: true }),
  difficulty: oneOf(['easy', 'medium', 'hard']),
  text: words(limits.question, { required: true }),
  options: list(record({ text: words(limits.option, { required: true }), correct: flag }), {
    most: 8,
    tooMany: 'too_many',
  }),
  answer: words(limits.question),
  guideline: words(limits.guideline),
};

const paper = {
  examId: id,
  examSubjectId: id,
  title: words(limits.name, { required: true }),
  minutes: whole(5, 480),
  instructions: words(limits.guideline),
  sections: some(
    list(
      record({
        id,
        title: words(limits.name, { required: true }),
        instructions: words(limits.reason),
        items: list(record({ questionId: id, marks: amount(0, 100, { above: true }) }), {
          most: 100,
          tooMany: 'too_many',
        }),
      }),
      { most: 12, tooMany: 'too_many' },
    ),
  ),
};

export const examShapes = {
  type: {
    version: optional(version),
    name: bothNames,
    category: oneOf([
      'class_test',
      'continuous',
      'midterm',
      'half_yearly',
      'annual',
      'practical',
      'subject_specific',
    ]),
    active: flag,
  },
  exam: { submissionKey, ...exam },
  examUpdate: { ...command, ...exam },
  schedule: { version, sessions: list(record(session), { most: 400, tooMany: 'too_many' }) },
  command,
  reason: { ...command, reason },
  note: { ...command, note },
  decision: { ...command, decision: oneOf(['approved', 'rejected']), note },
  marks: {
    version,
    entries: list(
      record({
        studentId: id,
        components: some(list(record(mark), { most: 8, tooMany: 'too_many' })),
      }),
      { most: limits.register, tooMany: 'too_many' },
    ),
  },
  assignment: { ...command, teacherId: id, reason },
  adjustment: { ...command, studentId: id, componentId: id, ...changedMark, reason },
  correction: {
    submissionKey,
    resultVersion: version,
    studentId: id,
    examSubjectId: id,
    componentId: id,
    ...changedMark,
    reason,
  },
  resultExport: { version: nullable(version), sectionId: nullable(id) },
  seatingRequest: { rooms, order: oneOf(['roll', 'mixed']) },
  seating: { version, rooms, seats: list(record(seat), { most: 3000, tooMany: 'too_many' }) },
  duty: { submissionKey, sessionId: id, roomId: id, staffId: id },
  replacement: { ...command, staffId: id, reason },
  dutyPublication: {
    submissionKey,
    duties: some(list(record({ id, version }), { most: 500, tooMany: 'too_many' })),
  },
  cards: { submissionKey, studentIds: some(ids(300)) },
  reissue: { submissionKey, issue: version, reason },
  question: { version: optional(version), submissionKey, ...question },
  questionStatus: { ...command, status: oneOf(['draft', 'active', 'retired']) },
  paper: { version: optional(version), submissionKey, ...paper },
  access: { kind: oneOf(['print', 'answer_key']) },
};
