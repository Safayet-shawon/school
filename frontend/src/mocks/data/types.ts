import type {
  Achievement,
  AcademicSession,
  AdmissionCycleInput,
  AcademicYear,
  ActivityEntry,
  ApplicantDetails,
  ApplicationEvent,
  ApplicationStatus,
  AppNotification,
  Approval,
  Assessment,
  AssignmentRecord,
  AuditRecord,
  CalendarEvent,
  Campus,
  ClassGroup,
  ClassLevel,
  CycleStatus,
  DocumentRecord,
  EnrollmentRules,
  EnrollmentSource,
  GuardianDetails,
  GuardianLink,
  ImportRun,
  InformationRequest,
  InstitutionSettings,
  LocalizedText,
  Member,
  Notice,
  Permission,
  PolicyKind,
  PolicyRevision,
  PromotionLineInput,
  PromotionStatus,
  RoleAssignment,
  RoleId,
  Room,
  Section,
  Shift,
  StudentPersonal,
  StudentStatus,
  Subject,
  SubjectMapping,
  Term,
  UncoveredLesson,
  User,
} from '@/api/types';
import type { SectionFacts } from '@/platform/access/scopes';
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

/** Where in the school something belongs. An application has no section yet. */
export type PlaceFacts = Omit<SectionFacts, 'id'> & { id?: string };

export interface NotificationRecord extends Omit<AppNotification, 'read'> {
  /** Everyone holding a permission, everyone a notice is addressed to, or one person. */
  to: { permission: Permission; within?: PlaceFacts } | { noticeId: string } | { userId: string };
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

/** The settings of one admission. Its seats and its state for families are worked out. */
export type CycleRow = AdmissionCycleInput & { id: string; version: number; status: CycleStatus };

export type EventRow = Omit<ApplicationEvent, 'actor'> & { actorId: string };
export type AssessmentRow = Omit<Assessment, 'recordedBy'> & { recordedById: string | null };

export interface ApplicationRow {
  id: string;
  version: number;
  /** What the family keeps. It is random, so it cannot be guessed from another one. */
  reference: string;
  /** Sent by the form, so pressing the button twice never makes two applications. */
  submissionKey: string;
  cycleId: string;
  status: ApplicationStatus;
  submittedAt: string;
  classId: string;
  groupId: string | null;
  shiftId: string;
  campusId: string;
  student: ApplicantDetails;
  guardians: GuardianDetails[];
  assessments: AssessmentRow[];
  request: InformationRequest | null;
  answer: string | null;
  /** Every step, oldest first. Nothing here is edited or removed. */
  events: EventRow[];
  studentId: string | null;
}

/** One document, first of an application and later of the student it became. */
export type DocumentRow = Omit<DocumentRecord, 'checkedBy'> & {
  checkedById?: string;
  applicationId: string | null;
  studentId: string | null;
};

/** The name is kept with the person and the student ID with the membership, never twice. */
export interface StudentRow {
  id: string;
  version: number;
  memberId: string;
  status: StudentStatus;
  personal: StudentPersonal;
  applicationId: string | null;
  achievements: Achievement[];
}

/** One year in one section. Class, group, shift, campus and year follow from the section. */
export interface EnrollmentRow {
  id: string;
  version: number;
  studentId: string;
  sectionId: string;
  sessionId: string | null;
  roll: number;
  startsOn: string;
  endsOn: string | null;
  /** Null while it is open. Whether an open one is running follows from its year. */
  closedAs: 'completed' | 'ended' | null;
  source: EnrollmentSource;
}

export type GuardianLinkRow = Omit<
  GuardianLink,
  'student' | 'institutionalId' | 'decidedBy' | 'endedBy' | 'simulated'
> & {
  studentId: string;
  /** The guardian's own membership, once someone has verified the link. */
  memberId: string | null;
  decidedById?: string;
  endedById?: string;
};

export type PromotionLineRow = PromotionLineInput & {
  /** Filled in when it is carried out, so the history never depends on later changes. */
  fromEnrollmentId?: string;
  toEnrollmentId?: string;
};

export interface PromotionRow {
  id: string;
  version: number;
  status: PromotionStatus;
  fromYearId: string;
  toYearId: string;
  createdById: string;
  createdAt: string;
  closedById?: string;
  closedAt?: string;
  reason?: string;
  lines: PromotionLineRow[];
}

export interface StudentData {
  cycles: CycleRow[];
  applications: ApplicationRow[];
  enrollmentRules: EnrollmentRules;
  students: StudentRow[];
  enrollments: EnrollmentRow[];
  documents: DocumentRow[];
  guardianLinks: GuardianLinkRow[];
  promotions: PromotionRow[];
}

export interface Dataset extends AcademicData, StudentData {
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
