import type {
  AcademicSession,
  AcademicYear,
  Achievement,
  ActivityEntry,
  AdmissionCycleInput,
  ApplicantDetails,
  ApplicationEvent,
  ApplicationStatus,
  AppNotification,
  Approval,
  Assessment,
  AssignmentRecord,
  AttendanceCheckpoint,
  AttendanceCorrection,
  AttendanceEvent,
  AttendanceStatus,
  AttendanceValue,
  AuditRecord,
  AvailabilityInput,
  CalendarEvent,
  Campus,
  ClassGroup,
  ClassLevel,
  ClassroomRecordInput,
  CoverStatus,
  CurriculumStatus,
  CycleStatus,
  DocumentRecord,
  EnrollmentRules,
  EnrollmentSource,
  GuardianDetails,
  GuardianLink,
  HomeworkAmendment,
  HomeworkInput,
  HomeworkMark,
  ImportRun,
  InformationRequest,
  InstitutionSettings,
  LessonPlanInput,
  LocalizedText,
  Member,
  Notice,
  PeriodTemplateInput,
  Permission,
  PlanStatus,
  PolicyKind,
  PolicyRevision,
  ProgressLine,
  PromotionLineInput,
  PromotionStatus,
  RecordStatus,
  RoleAssignment,
  RoleId,
  Room,
  SchedulingSettings,
  Section,
  Shift,
  StudentPersonal,
  StudentStatus,
  Subject,
  SubjectMapping,
  SyllabusChapter,
  Term,
  TimetableEntry,
  TimetableEvent,
  TimetableStatus,
  UncoveredLesson,
  User,
  WeeklyNeedUpdate,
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

/** Someone who can step in. Whether they are free at the moment comes from the routines. */
export interface FreeTeacherRecord {
  teacherId: string;
}

/**
 * Another teacher for one lesson on one date. It keeps what the lesson was, so the
 * history still reads correctly after the routine has changed.
 */
export interface CoverRow {
  id: string;
  version: number;
  status: CoverStatus;
  date: string;
  sectionId: string;
  subjectId: string;
  roomId: string | null;
  startsAt: string;
  endsAt: string;
  regularTeacherId: string;
  teacherId: string;
  reason: string;
  assignedById: string;
  assignedAt: string;
  cancelledById?: string;
  cancelledAt?: string;
  cancelReason?: string;
}

export type PeriodTemplateRow = PeriodTemplateInput & {
  id: string;
  version: number;
  status: RecordStatus;
};

/** Kept apart from the subject plan, so planning a routine never needs the right to change plans. */
export type WeeklyNeedRow = WeeklyNeedUpdate & { mappingId: string };
export type AvailabilityRow = AvailabilityInput & { id: string };
export type TimetableEventRow = Omit<TimetableEvent, 'actor'> & { actorId: string };

/** One version of the routine of one section. Year, class, shift and campus follow from the section. */
export interface TimetableRow {
  id: string;
  version: number;
  revision: number;
  status: TimetableStatus;
  sectionId: string;
  templateId: string;
  entries: TimetableEntry[];
  effectiveFrom: string | null;
  /** Null while nothing replaces it. It then runs until its academic year ends. */
  effectiveTo: string | null;
  updatedAt: string;
  changedById: string;
  events: TimetableEventRow[];
}

export interface CurriculumRow {
  id: string;
  version: number;
  yearId: string;
  classId: string;
  subjectId: string;
  status: CurriculumStatus;
  revision: number;
  chapters: SyllabusChapter[];
  approvedById: string | null;
  approvedAt: string | null;
  note: string;
  updatedAt: string;
}

/** The progress of one section through one chapter. Lines are only ever added, oldest first. */
export interface ProgressRow {
  sectionId: string;
  chapterId: string;
  lines: (Omit<ProgressLine, 'by'> & { byId: string })[];
}

export type LessonPlanRow = LessonPlanInput & {
  id: string;
  version: number;
  status: PlanStatus;
  /** The version of the syllabus the chapter was chosen from. */
  curriculumId: string | null;
};

export type HomeworkRow = HomeworkInput & {
  id: string;
  version: number;
  status: PlanStatus;
  curriculumId: string | null;
  amendments: (Omit<HomeworkAmendment, 'by'> & { byId: string })[];
};

/** Everything Phase 03 adds. It points at the academic records and repeats none of them. */
export interface PlanningData {
  periodTemplates: PeriodTemplateRow[];
  scheduling: SchedulingSettings;
  weeklyNeeds: WeeklyNeedRow[];
  availability: AvailabilityRow[];
  timetables: TimetableRow[];
  covers: CoverRow[];
  curriculums: CurriculumRow[];
  progress: ProgressRow[];
  lessonPlans: LessonPlanRow[];
  homework: HomeworkRow[];
}

/** One student in a register. What is not said about them is left out. */
export interface RegisterEntryRow {
  studentId: string;
  enrollmentId: string;
  roll: number;
  status: AttendanceStatus;
  minutesLate?: number;
  leftAt?: string;
  note?: string;
}

export interface RegisterChangeRow {
  studentId: string;
  before: AttendanceValue;
  after: AttendanceValue;
}

export interface RegisterEventRow {
  kind: AttendanceEvent['kind'];
  at: string;
  byId: string;
  reason: string;
  changes: RegisterChangeRow[];
}

/**
 * A register someone has started. It has the ID of its lesson, so a lesson never has two.
 * Everything about the lesson is written down with it: a routine, a teacher or a rule that
 * changes later does not change what was recorded.
 */
export interface RegisterRow {
  id: string;
  version: number;
  state: 'draft' | 'submitted';
  date: string;
  yearId: string;
  sectionId: string;
  subjectId: string;
  shiftId: string;
  roomId: string | null;
  timetableId: string | null;
  checkpoint: AttendanceCheckpoint;
  official: boolean;
  regularTeacherId: string | null;
  teacherId: string | null;
  substitute: boolean;
  period: LocalizedText;
  startsAt: string;
  endsAt: string;
  policyRevision: number;
  /** The students of the section on that date. Fixed once the register is submitted. */
  entries: RegisterEntryRow[];
  savedById: string;
  savedAt: string;
  submittedById: string | null;
  submittedAt: string | null;
  submissionKey: string | null;
  /** What was sent with that key, in one fixed form. It never changes, also not by a correction. */
  submissionPrint: string | null;
  events: RegisterEventRow[];
}

export interface AttendanceCorrectionRow {
  id: string;
  version: number;
  status: AttendanceCorrection['status'];
  registerId: string;
  reason: string;
  changes: RegisterChangeRow[];
  requestedById: string;
  requestedAt: string;
  decidedById: string | null;
  decidedAt: string | null;
  note: string;
}

/** Who was told about an absence. One line for each guardian, child and date, and never two. */
export interface AbsenceNoticeRow {
  date: string;
  studentId: string;
  userId: string;
  registerId: string;
}

export type ClassroomRecordRow = Omit<ClassroomRecordInput, 'version'> & {
  lessonId: string;
  version: number;
  date: string;
  startsAt: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  curriculumId: string | null;
  savedAt: string;
};

export interface HomeworkFollowUpRow {
  homeworkId: string;
  version: number;
  reviewed: boolean;
  savedById: string;
  savedAt: string;
  marks: { studentId: string; mark: HomeworkMark; note: string }[];
}

/** What happens in the classroom. The lessons themselves follow from the published routines. */
export interface TeachingData {
  registers: RegisterRow[];
  corrections: AttendanceCorrectionRow[];
  absenceNotices: AbsenceNoticeRow[];
  classroomRecords: ClassroomRecordRow[];
  followUps: HomeworkFollowUpRow[];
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

export interface Dataset extends AcademicData, StudentData, PlanningData, TeachingData {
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
  /** Wrong passwords for each ID, with the real time of the last one. */
  failedLogins: Record<string, { count: number; at: number }>;
  /** Numbers new records, so an ID is never used twice. */
  created: number;
}
