import { limits } from '@/shared/academic-planning/limits';
import { flag, id, list, nullable, oneOf, record, time, version, whole, words } from './shape';

/** What each change around a lesson has to look like. The contract says the same. */
const students = { most: limits.register, tooMany: 'too_many_students' };

const entry = record({
  studentId: id,
  status: oneOf(['unmarked', 'present', 'absent', 'late', 'excused']),
  minutesLate: nullable(whole(1, 480)),
  leftAt: nullable(time),
  note: words(limits.studentNote),
});
const entries = list(entry, students);

const submissionKey = (value: unknown, at: string, fields: Record<string, string>) => {
  words(64, { required: true })(value, at, fields);
  if (!fields[at] && (value as string).length < 8) fields[at] = 'malformed';
};

export const teachingShapes = {
  draft: { version, entries },
  submission: { version, submissionKey, entries },
  correction: { version, reason: words(limits.reason), entries },
  decision: { version, decision: oneOf(['approved', 'rejected']), note: words(limits.reason) },
  classroomRecord: {
    version,
    chapterId: nullable(id),
    topicIds: list(id, { most: limits.topics, tooMany: 'too_many_topics', unique: true }),
    taught: words(limits.taught),
    notes: words(limits.lessonNotes),
    completed: flag,
  },
  followUp: {
    version,
    reviewed: flag,
    students: list(
      record({
        studentId: id,
        mark: oneOf(['pending', 'done', 'not_done', 'excused']),
        note: words(limits.studentNote),
      }),
      students,
    ),
  },
} as const;
