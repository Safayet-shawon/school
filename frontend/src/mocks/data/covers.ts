import type { CoverAssignment, ScheduledLesson, Session, TimetableEntry } from '@/api/types';
import { timesOverlap, weekdayOf } from '@/shared/school-time';
import { clock } from '../clock';
import { isTeacher } from '../rules/academics';
import { audit } from './audit';
import { actorName, plain } from './names';
import {
  calendarOn,
  dayPlan,
  lessonOver,
  lessonsOn,
  personRef,
  reachesCourse,
  roomRef,
  routineOn,
  sectionBy,
  sectionRef,
  subjectRef,
  type DatedLesson,
} from './schedule';
import type { CoverRow, Dataset } from './types';

const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

export function coverView(data: Dataset, session: Session, row: CoverRow): CoverAssignment {
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    date: row.date,
    section: sectionRef(data, row.sectionId),
    subject: subjectRef(data, row.subjectId),
    room: roomRef(data, row.roomId),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    regularTeacher: personRef(data, row.regularTeacherId),
    teacher: personRef(data, row.teacherId),
    reason: row.reason,
    assignedBy: actorName(data, row.assignedById),
    assignedAt: row.assignedAt,
    ...(row.cancelledById
      ? {
          cancelledBy: actorName(data, row.cancelledById),
          cancelledAt: row.cancelledAt,
          cancelReason: row.cancelReason,
        }
      : {}),
    mayCancel:
      row.status === 'assigned' &&
      !lessonOver(row) &&
      reachesCourse(session, 'cover.assign', sectionBy(data, row.sectionId), row.subjectId),
  };
}

type Time = Pick<CoverRow, 'date' | 'startsAt' | 'endsAt'>;

/** Whether someone is free at a time on a date: active, not blocked, no lesson and no other cover. */
export function isFree(
  data: Dataset,
  teacherId: string,
  time: Time,
  lessons: readonly DatedLesson[] = lessonsOn(data, time.date),
) {
  return (
    isTeacher(data, teacherId) &&
    !data.availability.some(
      (row) =>
        row.kind === 'teacher' &&
        row.recordId === teacherId &&
        row.strength === 'blocked' &&
        row.weekday === weekdayOf(time.date) &&
        timesOverlap(row, time),
    ) &&
    // Someone whose own lesson is being covered is away, so they are not free either.
    !lessons.some(
      (item) =>
        !item.paused && item.entry.teacherId === teacherId && timesOverlap(item.period, time),
    ) &&
    !data.covers.some(
      (row) =>
        row.status === 'assigned' &&
        row.date === time.date &&
        row.teacherId === teacherId &&
        timesOverlap(row, time),
    )
  );
}

/** Everyone who could take a lesson. This looks at the whole school, whoever asks. */
export function freeTeachers(
  data: Dataset,
  lesson: DatedLesson,
  lessons: readonly DatedLesson[] = lessonsOn(data, lesson.date),
) {
  const { startsAt, endsAt } = lesson.period;
  const time = { date: lesson.date, startsAt, endsAt };
  return data.members.filter(
    (row) =>
      row.category === 'teacher' &&
      row.userId !== lesson.entry.teacherId &&
      isFree(data, row.userId, time, lessons),
  );
}

/**
 * The same people as a caller may read about them, whoever teaches the subject first, then the
 * least busy. What they teach and how much they have that day counts only where the caller may
 * see lessons, and so does the order, or it would give the rest away.
 */
export function coverChoices(data: Dataset, session: Session, lesson: DatedLesson) {
  const time = lesson.period;
  const lessons = lessonsOn(data, lesson.date);
  const sees = (sectionId: string, subjectId: string) =>
    (['cover.assign', 'timetables.view'] as const).some((permission) =>
      reachesCourse(session, permission, sectionBy(data, sectionId), subjectId),
    );
  return freeTeachers(data, lesson, lessons)
    .map((row) => ({
      ...personRef(data, row.userId),
      teachesSubject: data.mappings.some(
        (item) =>
          item.status === 'active' &&
          item.subjectId === lesson.entry.subjectId &&
          item.teachers.some(
            (teacher) =>
              teacher.teacherId === row.userId && sees(teacher.sectionId, item.subjectId),
          ),
      ),
      lessonsThatDay:
        lessons.filter(
          (item) =>
            item.entry.teacherId === row.userId &&
            !item.paused &&
            sees(item.section.id, item.entry.subjectId),
        ).length +
        data.covers.filter(
          (item) =>
            item.status === 'assigned' &&
            item.date === lesson.date &&
            item.teacherId === row.userId &&
            sees(item.sectionId, item.subjectId),
        ).length,
      prefersNot: data.availability.some(
        (item) =>
          item.kind === 'teacher' &&
          item.recordId === row.userId &&
          item.strength === 'avoid' &&
          item.weekday === weekdayOf(lesson.date) &&
          timesOverlap(item, time),
      ),
    }))
    .sort(
      (a, b) =>
        Number(b.teachesSubject) - Number(a.teachesSubject) ||
        Number(a.prefersNot) - Number(b.prefersNot) ||
        a.lessonsThatDay - b.lessonsThatDay ||
        a.name.en.localeCompare(b.name.en),
    );
}

/** Ends a cover and tells whoever would have taken it. It stays in the history. */
export function endCover(data: Dataset, session: Session, row: CoverRow, reason = '') {
  const { name } = sectionRef(data, row.sectionId);
  row.status = 'cancelled';
  row.version += 1;
  row.cancelledById = session.user.id;
  row.cancelledAt = clock.now;
  row.cancelReason = reason;
  audit(data, session, {
    action: 'status_changed',
    resource: 'cover',
    resourceId: row.id,
    resourceName: name,
    changes: [{ field: 'status', before: plain('assigned'), after: plain('cancelled') }],
    reason,
  });
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'timetable',
    title: {
      en: `You no longer cover ${name.en} on ${row.date}, ${row.startsAt}`,
      bn: `${row.date} তারিখ ${row.startsAt}-এ ${name.bn}-এ আপনার বদলি ক্লাস বাতিল হয়েছে`,
    },
    at: clock.now,
    target: 'routines',
    to: { userId: row.teacherId },
  });
}

/**
 * Brings covers in line with a routine that takes over. One whose lesson is gone, or has other
 * times, ends: it is assigned again if someone is still needed. The others stay, and only
 * follow their lesson into another room.
 */
export function settleCovers(
  data: Dataset,
  session: Session,
  rows: readonly { cover: CoverRow; entry: TimetableEntry | undefined }[],
) {
  for (const { cover, entry } of rows) {
    if (!entry) {
      endCover(data, session, cover);
    } else if (entry.roomId !== cover.roomId) {
      const before = roomRef(data, cover.roomId)?.name ?? null;
      cover.roomId = entry.roomId;
      cover.version += 1;
      audit(data, session, {
        action: 'updated',
        resource: 'cover',
        resourceId: cover.id,
        resourceName: sectionRef(data, cover.sectionId).name,
        changes: [{ field: 'roomId', before, after: roomRef(data, cover.roomId)?.name ?? null }],
      });
    }
  }
}

/**
 * Covers of classes that have no routine yet. They are still real lessons for whoever takes them,
 * unless the school is closed on that date or its examinations pause the lessons.
 */
export function looseCovers(data: Dataset, day: string): (ScheduledLesson & { row: CoverRow })[] {
  const { open, paused } = calendarOn(data, day);
  return data.covers
    .filter(
      (row) =>
        row.date === day && row.status === 'assigned' && !routineOn(data, row.sectionId, day),
    )
    .map((row) => {
      const section = sectionBy(data, row.sectionId)!;
      const period = data.periodTemplates
        .filter((item) => item.yearId === section.yearId && item.status === 'active')
        .flatMap((item) => dayPlan(item, weekdayOf(day))?.periods ?? [])
        .find((item) => item.startsAt === row.startsAt);
      return {
        row,
        id: `cover~${row.id}`,
        date: day,
        timetableId: null,
        section: sectionRef(data, row.sectionId),
        shiftId: section.shiftId,
        period: {
          id: period?.id ?? row.id,
          number: period?.number ?? null,
          name: period?.name ?? { en: 'Lesson', bn: 'ক্লাস' },
        },
        subject: subjectRef(data, row.subjectId),
        room: roomRef(data, row.roomId),
        teacher: personRef(data, row.regularTeacherId),
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        over: lessonOver(row),
        state: open && !paused ? ('planned' as const) : ('paused' as const),
        cover: { id: row.id, teacher: personRef(data, row.teacherId) },
      };
    });
}
