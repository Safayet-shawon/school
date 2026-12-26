import type {
  AcademicSession,
  AcademicYear,
  ActivityEntry,
  AppNotification,
  Approval,
  AssignmentRecord,
  AuditRecord,
  CalendarEvent,
  Campus,
  ClassGroup,
  ClassLevel,
  ImportRun,
  InstitutionSettings,
  LocalizedText,
  Member,
  Notice,
  Permission,
  PolicyKind,
  PolicyRevision,
  RoleAssignment,
  RoleId,
  Room,
  Section,
  Shift,
  Subject,
  SubjectMapping,
  Term,
  UncoveredLesson,
  User,
} from '@/api/types';
import type { RoleOverrides } from '../access';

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
  /** Everyone holding a permission, everyone a notice is addressed to, or one person. */
  to: { permission: Permission } | { noticeId: string } | { userId: string };
}

export interface LessonRecord extends Omit<
  UncoveredLesson,
  'absentTeacher' | 'className' | 'subject' | 'room'
> {
  teacherId: string;
  sectionId: string;
  subjectId: string;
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

/** What is saved of a master record. The rest is worked out from the other records. */
export type Saved<T> = Omit<T, 'dependents' | 'locked'>;

export interface AcademicData {
  campuses: Saved<Campus>[];
  years: Saved<AcademicYear>[];
  sessions: Saved<AcademicSession>[];
  terms: Saved<Term>[];
  shifts: Saved<Shift>[];
  classes: Saved<ClassLevel>[];
  groups: Saved<ClassGroup>[];
  sections: Saved<Section>[];
  subjects: Saved<Subject>[];
  mappings: Saved<SubjectMapping>[];
  rooms: Saved<Room>[];
  events: Saved<CalendarEvent>[];
}

export type MemberRow = Omit<Member, 'name' | 'roles'>;

export interface AssignmentRow
  extends
    RoleAssignment,
    Pick<
      AssignmentRecord,
      'memberId' | 'grantedAt' | 'grantReason' | 'revokedAt' | 'revokeReason'
    > {
  /** Null for the assignments the demo starts with. */
  grantedById: string | null;
  revokedById?: string;
}

export type PolicyRow = Omit<PolicyRevision, 'savedBy'> & { savedById: string | null };
export type AuditRow = Omit<AuditRecord, 'actor' | 'institution'>;
export type ImportRow = Omit<ImportRun, 'by'> & { byId: string };

export interface Dataset extends AcademicData {
  version: number;
  institution: string;
  settings: Omit<InstitutionSettings, 'defaultTheme' | 'emblem'>;
  people: Record<string, User>;
  /** Who belongs here and with which roles. Sessions and every permission check start from these. */
  members: MemberRow[];
  assignments: AssignmentRow[];
  roleOverrides: RoleOverrides;
  roleVersions: Partial<Record<RoleId, number>>;
  policies: Record<PolicyKind, PolicyRow[]>;
  audit: AuditRow[];
  imports: ImportRow[];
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
