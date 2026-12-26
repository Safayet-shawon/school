import type {
  ActivityEntry,
  AppNotification,
  Approval,
  Notice,
  SchoolDay,
  Session,
} from '@/api/types';
import { can, scopesOf } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { timesOverlap } from '@/shared/school-time';
import { demoDate, schoolDay, uncoveredTime, type AttendanceSource } from '../fixtures/school';
import { recordId } from '../fixtures/structure';
import type { ActivityRecord, ApprovalRecord, Dataset, NoticeRecord } from './types';
import { actorName, sectionName } from './names';
import { currentPolicy } from './policies';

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
  { authorId, ...rest }: NoticeRecord,
  today: string,
): Notice {
  return {
    ...rest,
    state: rest.publishedOn <= today ? 'published' : 'scheduled',
    author: nameIn(data, authorId),
  };
}

/** The rule for every reader: the notice is addressed to them and its date has come. */
export function receives(session: Session, notice: NoticeRecord, today: string): boolean {
  if (!session.membership || notice.publishedOn > today) return false;
  return (
    can(session, 'notices.view') &&
    (notice.audience === 'everyone' || session.membership.audiences.includes(notice.audience))
  );
}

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
    .filter(({ to }) => {
      if ('permission' in to) {
        const { permission, within } = to;
        if (!within) return can(session, permission);
        return scopesOf(session, permission).some((scope) => reachesSection(scope, within));
      }
      if ('userId' in to) return to.userId === session.user.id;
      const notice = data.notices.find((item) => item.id === to.noticeId);
      return (
        notice !== undefined &&
        notice.authorId !== session.user.id &&
        receives(session, notice, today)
      );
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map(({ to: _, ...rest }) => ({ ...rest, read: read.has(rest.id) }));
}

export function schoolDayView(data: Dataset): SchoolDay {
  // The same covers as in the routines, so sending someone from either page counts on both.
  const covers = data.covers.filter(
    (cover) =>
      cover.status === 'assigned' && cover.date === demoDate && timesOverlap(cover, uncoveredTime),
  );
  const covered = new Set(covers.map((cover) => cover.sectionId));
  const busy = new Set(covers.map((cover) => cover.teacherId));
  return schoolDay(
    data.institution,
    data.lessons
      .filter((lesson) => !covered.has(lesson.sectionId))
      .map(({ id, teacherId, sectionId, subjectId }) => {
        const section = data.sections.find((item) => item.id === sectionId)!;
        return {
          id,
          className: sectionName(data, section),
          subject: data.subjects.find((item) => item.id === subjectId)!.name,
          room: data.rooms.find((item) => item.id === section.roomId)?.code ?? '',
          absentTeacher: nameIn(data, teacherId),
        };
      }),
    data.freeTeachers
      .filter(({ teacherId }) => !busy.has(teacherId))
      .map(({ teacherId, detail }) => ({
        id: teacherId,
        name: nameIn(data, teacherId),
        detail,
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
