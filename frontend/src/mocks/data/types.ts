import type {
  ActivityEntry,
  AppNotification,
  Approval,
  LocalizedText,
  Notice,
  Permission,
  UncoveredLesson,
  User,
} from '@/api/types';

/**
 * How the synthetic records are kept. Records point at each other by ID, and
 * names are looked up when an answer is built, so nothing can disagree.
 */
export interface ApprovalRecord extends Omit<Approval, 'requestedBy'> {
  requestedById: string;
  decidedById?: string;
}

export interface NoticeRecord extends Omit<Notice, 'author' | 'state'> {
  authorId: string;
}

export interface ActivityRecord extends Omit<ActivityEntry, 'actor'> {
  actorId: string;
}

export interface NotificationRecord extends Omit<AppNotification, 'read'> {
  /** Everyone holding a permission, or everyone a notice is addressed to. */
  to: { permission: Permission } | { noticeId: string };
}

export interface LessonRecord extends Omit<UncoveredLesson, 'absentTeacher'> {
  teacherId: string;
}

export interface FreeTeacherRecord {
  teacherId: string;
  detail: LocalizedText;
}

export interface CoverRecord {
  lessonId: string;
  teacherId: string;
  assignedById: string;
}

export interface Dataset {
  version: number;
  institution: string;
  people: Record<string, User>;
  approvals: ApprovalRecord[];
  notices: NoticeRecord[];
  activity: ActivityRecord[];
  notifications: NotificationRecord[];
  /** Notification IDs each person has read. */
  reads: Record<string, string[]>;
  lessons: LessonRecord[];
  freeTeachers: FreeTeacherRecord[];
  covers: CoverRecord[];
  /** Wrong passwords for each ID, with the real time of the last one. */
  failedLogins: Record<string, { count: number; at: number }>;
  /** Numbers new records, so an ID is never used twice. */
  created: number;
}
