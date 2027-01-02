import type {
  ActivityEntry,
  AppNotification,
  Approval,
  LocalizedText,
  Notice,
  SchoolDay,
  Session,
} from '@/api/types';
import { can, scopesOf } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { timesOverlap } from '@/shared/school-time';
import {
  currentPeriod,
  demoDate,
  demoNow,
  schoolDay,
  type AttendanceSource,
} from '../fixtures/school';
import { recordId } from '../fixtures/structure';
import type { ActivityRecord, ApprovalRecord, Dataset, LessonRecord, NoticeRecord } from './types';
import { addressed, groupOf, isReleased } from './communications/notices';
import { isFree } from './covers';
import { hearsAbout } from './discipline';
import { roleIsOpen } from './modules';
import { actorName, plain } from './names';
import { currentPolicy } from './policies';
import { guardiansOf } from './registers';
import { lessonsOn, sectionBy, sectionRef, subjectRef } from './schedule';

const nameIn = (data: Dataset, id: string) => data.people[id]!.name;

export function approvalView(
  data: Dataset,
  { requestedById, decidedById: _, ...rest }: ApprovalRecord,
): Approval {
  return { ...rest, requestedBy: nameIn(data, requestedById) };
}

export function activityView(data: Dataset, { actorId, ...rest }: ActivityRecord): ActivityEntry {
  return { ...rest, actor: actorName(data, actorId) };
}

export function noticeView(
  data: Dataset,
  { authorId, hub: _, ...rest }: NoticeRecord,
  today: string,
): Notice {
  return {
    ...rest,
    state: rest.publishedOn <= today ? 'published' : 'scheduled',
    author: nameIn(data, authorId),
  };
}

/** The rule for every reader: it was released, its date has come and it is addressed to them. */
export const receives = (
  data: Dataset,
  session: Session,
  notice: NoticeRecord,
  today: string,
): boolean =>
  isReleased(notice) && notice.publishedOn <= today && addressed(data, groupOf(notice))(session);

export const newestFirst = (a: NoticeRecord, b: NoticeRecord) =>
  b.publishedOn.localeCompare(a.publishedOn);

/** One person's notifications. Someone else's never appear, whatever the request says. */
export function notificationsFor(
  data: Dataset,
  session: Session,
  today: string,
): AppNotification[] {
  const read = new Set(data.reads[session.user.id]);
  return data.notifications
    .filter(({ to, studentId }) => {
      if ('permission' in to) {
        const { permission, within } = to;
        if (!within) return can(session, permission);
        return scopesOf(session, permission).some((scope) => reachesSection(scope, within));
      }
      if ('userId' in to) {
        // A notice that names a child goes away together with the link to that child.
        return (
          to.userId === session.user.id &&
          (!studentId ||
            (roleIsOpen(data, 'guardian') && guardiansOf(data, studentId).has(session.user.id)))
        );
      }
      if (!('noticeId' in to)) return hearsAbout(data, session, to);
      const notice = data.notices.find((item) => item.id === to.noticeId);
      return (
        notice !== undefined &&
        notice.authorId !== session.user.id &&
        receives(data, session, notice, today)
      );
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map(({ to, ...rest }) => ({
      ...rest,
      // Lets a guardian of several children land on the right one.
      ...('childId' in to ? { studentId: to.childId } : {}),
      read: read.has(rest.id),
    }));
}

/**
 * The lesson an absent teacher leaves behind, as the routine in force has it. Without
 * one, someone away is still missed in the period that runs now.
 */
export function absenceOn(data: Dataset, { sectionId, subjectId, teacherId }: LessonRecord) {
  const lesson = lessonsOn(data, demoDate).find(
    (item) =>
      item.section.id === sectionId &&
      item.entry.subjectId === subjectId &&
      item.entry.teacherId === teacherId &&
      timesOverlap(item.period, currentPeriod),
  );
  const { startsAt, endsAt } = lesson?.period ?? currentPeriod;
  const roomId = lesson ? lesson.entry.roomId : sectionBy(data, sectionId)!.roomId;
  return { date: demoDate, startsAt, endsAt, sectionId, subjectId, teacherId, roomId };
}

/** What someone teaches, and until when today's routines and covers leave them free. */
function freeUntil(data: Dataset, teacherId: string): LocalizedText {
  const subject = data.mappings.find(
    (row) =>
      row.status === 'active' && row.teachers.some((teacher) => teacher.teacherId === teacherId),
  );
  const name = subject ? subjectRef(data, subject.subjectId).name : plain('');
  const starts = [
    ...lessonsOn(data, demoDate)
      .filter((item) => !item.paused && item.entry.teacherId === teacherId)
      .map((item) => item.period.startsAt),
    ...data.covers
      .filter(
        (row) => row.status === 'assigned' && row.date === demoDate && row.teacherId === teacherId,
      )
      .map((row) => row.startsAt),
  ].sort();
  const next = starts.find((time) => time >= currentPeriod.endsAt);
  const digits = (time: string) => time.replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!);
  if (next) {
    return {
      en: `${name.en}, free until ${next}`,
      bn: `${name.bn}, ${digits(next)} পর্যন্ত ফাঁকা`,
    };
  }
  return starts.length > 0
    ? { en: `${name.en}, free from now on`, bn: `${name.bn}, এখন থেকে ফাঁকা` }
    : { en: `${name.en}, free all day`, bn: `${name.bn}, সারাদিন ফাঁকা` };
}

export function schoolDayView(data: Dataset): SchoolDay {
  // The same covers as in the routines, so sending someone from either page counts on both.
  const covers = data.covers.filter((cover) => cover.status === 'assigned');
  const uncovered = data.lessons.filter((record) => {
    const lesson = absenceOn(data, record);
    return !covers.some(
      (cover) =>
        cover.date === lesson.date &&
        cover.sectionId === lesson.sectionId &&
        timesOverlap(cover, lesson),
    );
  });
  // Every class of a shift that is at school now has a lesson, with or without a routine here.
  const time = demoNow.slice(11, 16);
  const shifts = new Set(
    data.shifts
      .filter((row) => row.status === 'active' && row.startsAt <= time && time < row.endsAt)
      .map((row) => row.id),
  );
  const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
  const classes = data.sections.filter(
    (row) => row.status === 'active' && years.has(row.yearId) && shifts.has(row.shiftId),
  );
  return schoolDay(
    classes.length,
    uncovered.map((record) => {
      const lesson = absenceOn(data, record);
      return {
        id: record.id,
        className: sectionRef(data, lesson.sectionId).name,
        subject: subjectRef(data, lesson.subjectId).name,
        room: data.rooms.find((item) => item.id === lesson.roomId)?.code ?? '',
        absentTeacher: nameIn(data, lesson.teacherId),
      };
    }),
    data.freeTeachers
      .filter(({ teacherId }) => isFree(data, teacherId, { date: demoDate, ...currentPeriod }))
      .map(({ teacherId }) => ({
        id: teacherId,
        name: nameIn(data, teacherId),
        detail: freeUntil(data, teacherId),
      })),
  );
}

/** The names, shifts and target an attendance report shows, from the school's own settings. */
export function attendanceSource(
  data: Dataset,
  today: string,
  mayChoose: (shiftId: string) => boolean,
): AttendanceSource {
  return {
    target: currentPolicy(data, 'attendance', today).attendance!.targetPercent / 100,
    shifts: data.shifts
      .filter((shift) => shift.status === 'active' && mayChoose(shift.id))
      .map(({ id, name }) => ({ id, name })),
    classOf: (key) => {
      const own = data.classes.find((item) => item.id === recordId(data.institution, key));
      return own && { id: own.id, name: own.name };
    },
  };
}
