import type {
  AttendanceSummary,
  Classroom,
  ClassroomChapter,
  ClassroomRecord,
  LessonStage,
  ScheduledLesson,
  Session,
  SyllabusChapter,
  TeacherClass,
  TeacherClassDetail,
  TeacherTask,
  TeachingDay,
  TeachingLesson,
  TeachingSlot,
} from '@/api/types';
import { addDays, daysBetween, timesOverlap, weekdayOf } from '@/shared/school-time';
import { clock, today } from '../clock';
import { homeworkView, planView, seesPlan } from '../handlers/planning';
import { coursesOf } from '../rules/scheduling';
import { absentInARow, monthStart, summaryOf } from './attendance-reports';
import { looseCovers } from './covers';
import { approvedOf, chapterOf, chapterRef, linesOf, progressOf } from './curriculum';
import { followUpSummary } from './follow-up';
import { yearClosed } from './links';
import { openRoles } from './modules';
import {
  blockOf,
  factsOn,
  isOverdue,
  plannedFor,
  reachesLesson,
  registerSummary,
  rosterOn,
  studentRef,
  type LessonFacts,
} from './registers';
import {
  calendarOn,
  dayPlan,
  eventView,
  findLesson,
  lessonOver,
  lessonView,
  personRef,
  reachesCourse,
  roomRef,
  sectionBy,
  sectionRef,
  subjectRef,
  templateBy,
} from './schedule';
import { classRef, shiftRef } from './students';
import type { ClassroomRecordRow, Dataset } from './types';

/** How far back a teacher is reminded of a lesson without a record. */
const recordDays = 7;
/** How far ahead "upcoming" looks. */
const aheadDays = 7;
/** Absences in a row after which a class teacher is asked to follow up. An example value. */
const inARow = 3;

/** A lesson as the routine shows it. One whose routine is gone is told from its register. */
export function scheduledLesson(data: Dataset, facts: LessonFacts): ScheduledLesson {
  const planned = findLesson(data, facts.id);
  if (planned) return lessonView(data, planned);
  const [loose] = looseCovers(data, facts.date)
    .filter((item) => item.id === facts.id)
    .map(({ row: _, ...lesson }) => lesson);
  if (loose) return loose;
  return {
    id: facts.id,
    date: facts.date,
    timetableId: facts.timetableId,
    section: sectionRef(data, facts.sectionId),
    shiftId: facts.shiftId,
    period: { id: facts.id, number: null, name: facts.period },
    subject: subjectRef(data, facts.subjectId),
    room: roomRef(data, facts.roomId),
    teacher: facts.regularTeacherId ? personRef(data, facts.regularTeacherId) : null,
    startsAt: facts.startsAt,
    endsAt: facts.endsAt,
    over: lessonOver(facts),
    state: 'planned',
    cover: null,
  };
}

export function stageOf(facts: LessonFacts): LessonStage {
  if (facts.paused) return 'paused';
  if (lessonOver(facts)) return 'finished';
  return `${facts.date}T${facts.startsAt}` <= clock.now.slice(0, 16) ? 'current' : 'upcoming';
}

export const recordOf = (data: Dataset, lessonId: string) =>
  data.classroomRecords.find((row) => row.lessonId === lessonId);

export function recordView(data: Dataset, row: ClassroomRecordRow): ClassroomRecord {
  const chapter = chapterOf(data, row.curriculumId, row.chapterId);
  return {
    lessonId: row.lessonId,
    version: row.version,
    date: row.date,
    teacher: personRef(data, row.teacherId).name,
    chapter: chapterRef(data, row.curriculumId, row.chapterId),
    topics: chapter?.topics.filter((topic) => row.topicIds.includes(topic.id)) ?? [],
    taught: row.taught,
    notes: row.notes,
    completed: row.completed,
    savedAt: row.savedAt,
  };
}

type Course = Pick<LessonFacts, 'sectionId' | 'subjectId'>;

const sameCourse = (a: Course, b: Course) =>
  a.sectionId === b.sectionId && a.subjectId === b.subjectId;

/** The newest completed record of a course before a moment. */
const lastRecord = (data: Dataset, course: Course, before = '9999') =>
  data.classroomRecords
    .filter(
      (row) => row.completed && sameCourse(row, course) && `${row.date}T${row.startsAt}` < before,
    )
    .sort((a, b) => `${b.date}T${b.startsAt}`.localeCompare(`${a.date}T${a.startsAt}`))[0];

const plansOf = (data: Dataset, session: Session, facts: LessonFacts) =>
  data.lessonPlans
    .filter(
      (row) =>
        row.status !== 'archived' &&
        (row.lessonId === facts.id ||
          (!row.lessonId && row.date === facts.date && sameCourse(row, facts))) &&
        // A substitute reads the plan of the one lesson they take, once it is published.
        (seesPlan(data, session, row) ||
          (row.status === 'published' && reachesLesson(data, session, 'planning.view', facts))),
    )
    .sort((a, b) => Number(b.status === 'published') - Number(a.status === 'published'));

/** The register of a lesson, unless the school does not keep one for it. */
function registerFor(data: Dataset, session: Session, facts: LessonFacts) {
  if (!reachesLesson(data, session, 'attendance.view', facts)) return null;
  const kept = facts.row || blockOf(data, session, facts) !== 'not_in_policy';
  return kept ? registerSummary(data, session, facts) : null;
}

export function teachingLesson(
  data: Dataset,
  session: Session,
  facts: LessonFacts,
): TeachingLesson {
  const record = recordOf(data, facts.id);
  const status = plansOf(data, session, facts)[0]?.status;
  return {
    lesson: scheduledLesson(data, facts),
    mine: facts.teacherId === session.user.id,
    stage: stageOf(facts),
    attendance: registerFor(data, session, facts),
    preparation: status === 'published' || status === 'draft' ? status : 'none',
    record: !record ? 'none' : record.completed ? 'completed' : 'open',
    mayOpen: reachesLesson(data, session, 'planning.view', facts),
  };
}

const courseName = (data: Dataset, course: Course) => {
  const [subject, section] = [
    subjectRef(data, course.subjectId).name,
    sectionRef(data, course.sectionId).name,
  ];
  return { en: `${subject.en}, ${section.en}`, bn: `${subject.bn}, ${section.bn}` };
};

/** What is still open for one teacher. Every line stands for a record that is really missing. */
export function tasksOf(data: Dataset, session: Session): TeacherTask[] {
  const me = session.user.id;
  const back = daysBetween(addDays(today(), -14), today());
  const mine = back.flatMap((day) =>
    factsOn(data, day).filter((facts) => facts.teacherId === me && !facts.paused),
  );
  const describe = (course: Course) => ({
    section: sectionRef(data, course.sectionId),
    subject: subjectRef(data, course.subjectId),
  });
  const attendance = mine
    .filter(
      (facts) =>
        (isOverdue(data, facts) || facts.row?.state === 'draft') &&
        reachesLesson(data, session, 'attendance.submit', facts) &&
        blockOf(data, session, facts) === null,
    )
    .map((facts): TeacherTask => ({
      id: `attendance~${facts.id}`,
      kind: 'attendance',
      title: courseName(data, facts),
      ...describe(facts),
      date: facts.date,
      targetId: facts.id,
      count: null,
    }));
  const records = mine
    .filter(
      (facts) =>
        facts.date >= addDays(today(), -recordDays) &&
        lessonOver(facts) &&
        !recordOf(data, facts.id)?.completed &&
        reachesLesson(data, session, 'classroom.record', facts),
    )
    .map((facts): TeacherTask => ({
      id: `record~${facts.id}`,
      kind: 'record',
      title: courseName(data, facts),
      ...describe(facts),
      date: facts.date,
      targetId: facts.id,
      count: null,
    }));

  /** Lessons that were recorded after the progress of their chapter was last updated. */
  const waiting = new Map<string, ClassroomRecordRow[]>();
  for (const row of data.classroomRecords) {
    if (!row.completed || !row.chapterId || row.teacherId !== me) continue;
    const last = linesOf(data, row.sectionId, row.chapterId).at(-1);
    if (last && last.at >= row.savedAt) continue;
    const section = sectionBy(data, row.sectionId);
    if (!reachesCourse(session, 'curriculum.progress', section, row.subjectId)) continue;
    const key = `${row.sectionId}~${row.subjectId}`;
    waiting.set(key, [...(waiting.get(key) ?? []), row]);
  }
  const progress = [...waiting].flatMap(([key, rows]): TeacherTask[] => {
    const newest = rows.reduce((a, b) => (a.date >= b.date ? a : b));
    if (!newest.curriculumId) return [];
    return [
      {
        id: `progress~${key}`,
        kind: 'progress',
        title: courseName(data, newest),
        ...describe(newest),
        date: newest.date,
        targetId: newest.curriculumId,
        count: rows.length,
      },
    ];
  });

  const homework = data.homework.flatMap((row): TeacherTask[] => {
    const own = row.teacherId === me && followUpSummary(data, session, row);
    if (!own || !own.mayFollowUp || own.state === 'reviewed' || row.dueOn > today()) return [];
    return [
      {
        id: `homework~${row.id}`,
        kind: 'homework',
        title: { en: row.title, bn: row.title },
        ...describe(row),
        date: row.dueOn,
        targetId: row.id,
        count: own.total - own.marked,
      },
    ];
  });
  const oldest = (a: TeacherTask, b: TeacherTask) => a.date.localeCompare(b.date);
  return [
    ...attendance.sort(oldest),
    ...records.sort(oldest),
    ...progress.sort(oldest),
    ...homework.sort(oldest),
  ];
}

/** Everything of one day in the order it happens, with the free periods in between. */
function slotsOf(data: Dataset, session: Session, day: string): TeachingSlot[] {
  const me = session.user.id;
  const own = factsOn(data, day).filter(
    (facts) => !facts.gone && (facts.teacherId === me || facts.regularTeacherId === me),
  );
  const lessons = own.map((facts): TeachingSlot => ({
    kind: 'lesson',
    startsAt: facts.startsAt,
    endsAt: facts.endsAt,
    name: facts.period,
    lessons: [teachingLesson(data, session, facts)],
  }));
  const templates = new Set(
    own.flatMap((facts) => {
      const row = data.timetables.find((item) => item.id === facts.timetableId);
      return row ? [row.templateId] : [];
    }),
  );
  const slots = [...lessons];
  for (const id of templates) {
    for (const period of dayPlan(templateBy(data, id), weekdayOf(day))?.periods ?? []) {
      // Two shifts can overlap. What someone really does comes first, then the first shift.
      if (slots.some((slot) => timesOverlap(slot, period))) continue;
      slots.push({
        kind: period.kind === 'lesson' ? 'free' : period.kind,
        startsAt: period.startsAt,
        endsAt: period.endsAt,
        name: period.name,
        lessons: [],
      });
    }
  }
  return slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function teachingDay(data: Dataset, session: Session): TeachingDay {
  const me = session.user.id;
  const { open, events } = calendarOn(data, today());
  const slots = slotsOf(data, session, today());
  const mine = slots.flatMap((slot) => slot.lessons).filter((item) => item.mine);
  let next: TeachingLesson | null = null;
  for (const day of daysBetween(today(), addDays(today(), 14))) {
    const found = factsOn(data, day).find(
      (facts) => facts.teacherId === me && !facts.paused && !lessonOver(facts),
    );
    if (found) {
      next = teachingLesson(data, session, found);
      break;
    }
  }
  const tasks = tasksOf(data, session);
  const until = addDays(today(), aheadDays);
  const soon = (day: string) => day >= today() && day <= until;
  return {
    now: clock.now,
    date: today(),
    open,
    events: events.map(eventView),
    slots,
    next,
    tasks,
    summary: {
      lessons: mine.filter((item) => item.stage !== 'paused').length,
      completed: mine.filter((item) => item.record === 'completed').length,
      pendingAttendance: tasks.filter((task) => task.kind === 'attendance').length,
      covers: data.covers.filter(
        (row) => row.status === 'assigned' && row.teacherId === me && !lessonOver(row),
      ).length,
      upcoming:
        data.homework.filter(
          (row) => row.teacherId === me && row.status === 'published' && soon(row.dueOn),
        ).length +
        data.lessonPlans.filter(
          (row) => row.teacherId === me && row.status === 'draft' && soon(row.date),
        ).length,
    },
  };
}

/** The sections of someone's own work, with what they are there. */
function ownParts(data: Dataset, session: Session) {
  const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
  const roles = openRoles(data, session);
  return data.sections
    .filter((section) => section.status === 'active' && years.has(section.yearId))
    .flatMap((section) => {
      const classTeacher = roles.some(
        ({ role, scope }) =>
          role === 'class_teacher' &&
          scope.kind === 'sections' &&
          scope.sectionIds.includes(section.id),
      );
      const subjectIds = coursesOf(data, section.id)
        .map((course) => course.subjectId)
        .filter(
          (subjectId) =>
            plannedFor(data, session, { sectionId: section.id, subjectId }) ||
            roles.some(
              ({ role, scope }) =>
                role === 'subject_teacher' &&
                scope.kind === 'subject' &&
                scope.subjectId === subjectId &&
                scope.sectionIds.includes(section.id),
            ),
        );
      return classTeacher || subjectIds.length > 0 ? [{ section, classTeacher, subjectIds }] : [];
    });
}

type Part = ReturnType<typeof ownParts>[number];

const seesFacts = ({ classTeacher, subjectIds }: Part, facts: LessonFacts) =>
  classTeacher || subjectIds.includes(facts.subjectId);

function classView(data: Dataset, session: Session, part: Part): TeacherClass {
  const { section, classTeacher, subjectIds } = part;
  const official = factsOn(data, today()).find(
    (facts) =>
      facts.sectionId === section.id && facts.official && !facts.paused && seesFacts(part, facts),
  );
  return {
    section: sectionRef(data, section.id),
    class: classRef(data, section.classId),
    shift: shiftRef(data, section.shiftId),
    room: roomRef(data, section.roomId),
    classTeacher,
    subjects: subjectIds.map((id) => subjectRef(data, id)),
    students: rosterOn(data, section.id, today()).length,
    today: official ? registerSummary(data, session, official) : null,
  };
}

export const ownClasses = (data: Dataset, session: Session) =>
  ownParts(data, session)
    .map((part) => classView(data, session, part))
    .sort(
      (a, b) =>
        Number(b.classTeacher) - Number(a.classTeacher) ||
        a.section.name.en.localeCompare(b.section.name.en, 'en', { numeric: true }),
    );

/** Students a class teacher should look after, from the figures on the same page. */
function followUps(data: Dataset, summary: AttendanceSummary): TeacherClassDetail['followUp'] {
  return summary.students
    .filter((row) => row.active)
    .flatMap(({ student, tally }): TeacherClassDetail['followUp'] => {
      const absent = absentInARow(data, summary.section.id, student.id, summary.from);
      if (absent >= inARow) return [{ student, reason: 'absent_in_a_row', value: absent }];
      return tally.percent !== null && tally.percent < summary.minimumPercent
        ? [{ student, reason: 'below_minimum', value: tally.percent }]
        : [];
    });
}

export function ownClass(
  data: Dataset,
  session: Session,
  sectionId: string,
): TeacherClassDetail | undefined {
  const part = ownParts(data, session).find((item) => item.section.id === sectionId);
  if (!part) return undefined;
  const { section, classTeacher, subjectIds } = part;
  const range = { from: monthStart(), to: today() };
  const summary = classTeacher ? summaryOf(data, { sectionId, subjectId: null, ...range }) : null;
  // A class teacher sees how every subject of the section stands. Others see their own.
  const shown = classTeacher
    ? coursesOf(data, sectionId)
        .map((course) => course.subjectId)
        .sort((a, b) => Number(subjectIds.includes(b)) - Number(subjectIds.includes(a)))
    : subjectIds;
  const ahead = daysBetween(today(), addDays(today(), 14));
  const upcoming = ahead.flatMap((day) =>
    factsOn(data, day).filter(
      (facts) =>
        facts.sectionId === sectionId && !facts.gone && !facts.paused && !lessonOver(facts),
    ),
  );
  const year = data.years.find((row) => row.id === section.yearId)!;
  return {
    ...classView(data, session, part),
    roster: rosterOn(data, sectionId, today()).map((row) => ({
      student: studentRef(data, row.studentId, row.roll),
      joinedOn: row.startsOn,
    })),
    former: classTeacher
      ? data.enrollments
          .filter(
            (row) =>
              row.sectionId === sectionId &&
              row.endsOn !== null &&
              row.endsOn >= year.startsOn &&
              row.endsOn <= today() &&
              rosterOn(data, sectionId, today()).every((item) => item.studentId !== row.studentId),
          )
          .map((row) => ({
            student: studentRef(data, row.studentId, row.roll),
            leftOn: row.endsOn!,
          }))
      : [],
    summary,
    courses: shown.map((subjectId) => {
      const course = { yearId: section.yearId, classId: section.classId, subjectId };
      const syllabus = approvedOf(data, course);
      const last = lastRecord(data, { sectionId, subjectId });
      const next = upcoming.find((facts) => facts.subjectId === subjectId);
      const { tally } = summaryOf(data, { sectionId, subjectId, ...range });
      return {
        subject: subjectRef(data, subjectId),
        curriculumId: syllabus?.id ?? null,
        progress: syllabus ? progressOf(data, sectionId, syllabus.chapters) : null,
        attendance: tally.counted > 0 ? tally : null,
        lastRecord: last ? recordView(data, last) : null,
        nextLesson: next ? scheduledLesson(data, next) : null,
      };
    }),
    followUp: summary ? followUps(data, summary) : [],
    missing: daysBetween(range.from, range.to)
      .flatMap((day) => factsOn(data, day))
      .filter(
        (facts) =>
          facts.sectionId === sectionId && seesFacts(part, facts) && isOverdue(data, facts),
      )
      .map((facts) => registerSummary(data, session, facts)),
  };
}

function chapterView(
  data: Dataset,
  curriculumId: string,
  sectionId: string,
  chapter: SyllabusChapter | undefined,
): ClassroomChapter | null {
  if (!chapter) return null;
  const last = linesOf(data, sectionId, chapter.id).at(-1);
  const taught = new Set(last?.topicIds);
  return {
    chapter: chapterRef(data, curriculumId, chapter.id)!,
    taught: chapter.topics.filter((topic) => taught.has(topic.id)),
    left: chapter.topics.filter((topic) => !taught.has(topic.id)),
    lessonsTaught: last?.lessonsTaught ?? 0,
    plannedLessons: chapter.plannedLessons,
    objectives: chapter.objectives,
  };
}

function syllabusOf(data: Dataset, session: Session, facts: LessonFacts): Classroom['syllabus'] {
  const { sectionId, subjectId } = facts;
  const section = sectionBy(data, sectionId)!;
  const row = approvedOf(data, { yearId: section.yearId, classId: section.classId, subjectId });
  if (!row) return null;
  const status = (chapter: SyllabusChapter) =>
    linesOf(data, sectionId, chapter.id).at(-1)?.status ?? 'not_started';
  // The chapter that is under way, else the first that is not finished.
  const current =
    row.chapters.find((chapter) => status(chapter) === 'in_progress') ??
    row.chapters.find((chapter) => status(chapter) !== 'completed');
  const next = row.chapters.find(
    (chapter) => chapter !== current && status(chapter) !== 'completed',
  );
  return {
    curriculumId: row.id,
    revision: row.revision,
    progress: progressOf(data, sectionId, row.chapters),
    current: chapterView(data, row.id, sectionId, current),
    next: chapterView(data, row.id, sectionId, next),
    mayUpdate:
      !yearClosed(data, section.yearId) &&
      reachesCourse(session, 'curriculum.progress', section, subjectId),
  };
}

export const mayRecordLesson = (data: Dataset, session: Session, facts: LessonFacts) =>
  stageOf(facts) !== 'upcoming' &&
  stageOf(facts) !== 'paused' &&
  !yearClosed(data, facts.yearId) &&
  reachesLesson(data, session, 'classroom.record', facts);

export function classroomView(data: Dataset, session: Session, facts: LessonFacts): Classroom {
  const { sectionId, subjectId } = facts;
  const section = sectionBy(data, sectionId)!;
  const [plan] = plansOf(data, session, facts);
  const record = recordOf(data, facts.id);
  const previous = lastRecord(data, facts, `${facts.date}T${facts.startsAt}`);
  return {
    now: clock.now,
    lesson: scheduledLesson(data, facts),
    classId: section.classId,
    stage: stageOf(facts),
    attendance: registerFor(data, session, facts),
    previous: previous ? recordView(data, previous) : null,
    plan: plan ? planView(data, session, plan) : null,
    record: record ? recordView(data, record) : null,
    // Work that is out and not looked through yet, and whatever was given in this lesson.
    homework: data.homework
      .filter(
        (row) =>
          sameCourse(row, facts) &&
          row.status === 'published' &&
          row.assignedOn <= facts.date &&
          (row.assignedOn === facts.date ||
            followUpSummary(data, session, row)?.state !== 'reviewed'),
      )
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
      .map((row) => homeworkView(data, session, row)),
    syllabus: syllabusOf(data, session, facts),
    mayRecord: mayRecordLesson(data, session, facts),
    mayPlan:
      !yearClosed(data, facts.yearId) &&
      reachesCourse(session, 'planning.manage', section, subjectId),
  };
}
