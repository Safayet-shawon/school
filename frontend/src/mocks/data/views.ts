import type {
  ActivityEntry,
  AppNotification,
  Approval,
  Notice,
  SchoolDay,
  Session,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { schoolDay } from '../fixtures/school';
import type { ActivityRecord, ApprovalRecord, Dataset, NoticeRecord } from './types';

const nameIn = (data: Dataset, id: string) => data.people[id]!.name;

export function approvalView(
  data: Dataset,
  { requestedById, decidedById: _, ...rest }: ApprovalRecord,
): Approval {
  return { ...rest, requestedBy: nameIn(data, requestedById) };
}

export function activityView(data: Dataset, { actorId, ...rest }: ActivityRecord): ActivityEntry {
  return { ...rest, actor: nameIn(data, actorId) };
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
      if ('permission' in to) return can(session, to.permission);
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
  const covered = new Set(data.covers.map((cover) => cover.lessonId));
  const busy = new Set(data.covers.map((cover) => cover.teacherId));
  return schoolDay(
    data.institution,
    data.lessons
      .filter((lesson) => !covered.has(lesson.id))
      .map(({ teacherId, ...rest }) => ({ ...rest, absentTeacher: nameIn(data, teacherId) })),
    data.freeTeachers
      .filter(({ teacherId }) => !busy.has(teacherId))
      .map(({ teacherId, detail }) => ({
        id: teacherId,
        name: nameIn(data, teacherId),
        detail,
      })),
  );
}
