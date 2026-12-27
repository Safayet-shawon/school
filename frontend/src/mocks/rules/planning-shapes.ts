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
  time,
  version,
  weekday,
  whole,
  words,
  type Check,
} from './shape';

/** What each change of academic planning has to look like. The contract says the same. */
const reason = words(limits.reason);

const templateInput = {
  name: bothNames,
  yearId: id,
  shiftId: id,
  campusId: nullable(id),
  days: list(
    record({
      weekdays: list(weekday, { most: 7, tooMany: 'twice', unique: true }),
      periods: list(
        record({
          id,
          kind: oneOf(['lesson', 'assembly', 'break', 'other']),
          number: nullable(whole(1, 20)),
          name: bothNames,
          startsAt: time,
          endsAt: time,
        }),
        { most: limits.periods, tooMany: 'too_many_periods' },
      ),
    }),
    { most: limits.dayGroups, tooMany: 'too_many_day_groups' },
  ),
};

const entries = list(
  record({
    id,
    weekday,
    periodId: id,
    subjectId: id,
    teacherId: nullable(id),
    roomId: nullable(id),
  }),
  { most: limits.lessons, tooMany: 'too_many_lessons' },
);

/** Empty or made up for something new. It gets its own ID when it is saved. */
const anyId = words(Infinity);

const topicIds = list(id, { most: limits.topics, tooMany: 'too_many_topics', unique: true });

const planInput = {
  title: words(limits.name, { required: true }),
  sectionId: id,
  subjectId: id,
  teacherId: id,
  date: day,
  lessonId: nullable(id),
  chapterId: nullable(id),
  topicIds,
  objectives: words(limits.objectives, { required: true }),
  activities: words(limits.activities),
  materials: words(limits.materials),
  durationMinutes: whole(5, 240),
  notes: words(limits.planNotes),
};

const eachFile = list(
  record({
    name: words(limits.name, { required: true }),
    contentType: oneOf(['application/pdf', 'image/jpeg', 'image/png']),
    size: whole(1, limits.fileBytes),
  }),
  { most: limits.files, tooMany: 'too_many_files' },
);

/** The form shows one message for the whole list, so a bad file marks the list as well. */
const files: Check = (value, at, fields) => {
  const found: Record<string, string> = {};
  eachFile(value, at, found);
  if (Object.keys(found).length > 0) Object.assign(fields, { [at]: 'file', ...found });
};

const homeworkInput = {
  kind: oneOf(['homework', 'classwork']),
  title: words(limits.name, { required: true }),
  instructions: words(limits.instructions, { required: true }),
  sectionId: id,
  subjectId: id,
  teacherId: id,
  lessonPlanId: nullable(id),
  chapterId: nullable(id),
  assignedOn: day,
  dueOn: day,
  files,
};

export const shapes = {
  template: templateInput,
  templateUpdate: { ...templateInput, version },
  templateStatus: {
    status: oneOf(['active', 'archived']),
    version,
    reason: optional(reason),
  },
  planStatus: {
    status: oneOf(['draft', 'published', 'archived']),
    version,
    reason: optional(reason),
  },
  settings: {
    version,
    requireReview: flag,
    separateReviewer: flag,
    maxLessonsPerDay: whole(1, 12),
    maxLessonsInRow: whole(1, 12),
    maxLessonsPerWeek: whole(1, 60),
    examinationsPauseLessons: flag,
  },
  weeklyNeed: {
    version,
    requiredPeriods: whole(0, 30),
    recommendedPeriods: nullable(whole(0, 30)),
  },
  availability: {
    kind: oneOf(['teacher', 'room', 'section']),
    recordId: id,
    weekday,
    startsAt: time,
    endsAt: time,
    strength: oneOf(['blocked', 'avoid']),
    reason: words(limits.absence),
  },
  curriculum: { yearId: id, classId: id, subjectId: id },
  curriculumUpdate: {
    version,
    chapters: list(
      record({
        id: anyId,
        termId: id,
        title: bothNames,
        objectives: words(limits.objectives),
        topics: list(record({ id: anyId, title: bothNames }), {
          most: limits.topics,
          tooMany: 'too_many_topics',
        }),
        plannedLessons: whole(1, 100),
        targetDate: day,
      }),
      { most: limits.chapters, tooMany: 'too_many_chapters' },
    ),
  },
  approval: { version, note: reason },
  progress: {
    sectionId: id,
    chapterId: id,
    version,
    status: oneOf(['not_started', 'in_progress', 'completed', 'needs_revision']),
    topicIds,
    lessonsTaught: whole(0, 200),
    note: reason,
  },
  timetable: { sectionId: id, templateId: id, copyFromId: nullable(id) },
  timetableUpdate: { version, templateId: id, entries },
  timetableCheck: { timetableId: id, templateId: id, entries, effectiveFrom: optional(day) },
  suggestions: {
    timetableId: id,
    templateId: id,
    entries,
    slot: optional(record({ weekday, periodId: id })),
  },
  review: { version, step: oneOf(['approve', 'return']), reason },
  withdrawal: { version, reason },
  cover: { lessonId: id, teacherId: id, reason: optional(reason) },
  coverCancellation: { version, reason },
  lessonPlan: planInput,
  lessonPlanUpdate: { ...planInput, version },
  homework: homeworkInput,
  homeworkUpdate: { ...homeworkInput, version, reason },
} satisfies Record<string, Record<string, Check>>;
