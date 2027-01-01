import type {
  DisciplineCategory,
  DisciplineEvidence,
  CaseEvent,
  CaseState,
  IncidentWords,
  InterventionKind,
  InterventionOutcome,
  MeetingStatus,
  ResolutionOutcome,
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
import type { GuardianRequest } from '@/api/types';
import type { AssetData } from './asset-types';
import type { ExaminationData } from './exam-types';
import type { FinanceData } from './finance-types';
import type { InventoryData } from './inventory-types';
import type { StaffData } from './staff-types';
import type { AiData } from './ai/types';
import type { CommunicationData, NoticeHub } from './communications/types';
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
  /** What the communication hub adds. Without it the notice was published right away. */
  hub?: NoticeHub;
}

export interface ActivityRecord extends Omit<ActivityEntry, 'actor'> {
  actorId: string;
}

/** Where in the school something belongs. An application has no section yet. */
export type PlaceFacts = Omit<SectionFacts, 'id'> & { id?: string };

export interface NotificationRecord extends Omit<AppNotification, 'read'> {
  /** Everyone holding a permission, everyone a notice is addressed to, or one person. */
  to:
    | { permission: Permission; within?: PlaceFacts }
    | { noticeId: string }
    | { userId: string }
    /** Whoever handles this level of a case, except the person who did it. */
    | { caseId: string; level: number; byId: string }
    /** One person, as long as they may still see the case or review its work. */
    | { caseId: string; personId: string }
    /** A guardian, as long as the link to this very child is verified. */
    | { childId: string; guardianId: string };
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

/** The lesson that was planned for a review. Whether it still takes place is asked each time. */
export interface PlannedLesson {
  id: string;
  date: string;
  subjectId: string;
}

export interface CorrectiveTaskRow {
  id: string;
  version: number;
  level: number;
  instructions: string;
  assignedById: string;
  assignedAt: string;
  dueOn: string;
  reviewerId: string;
  lesson: PlannedLesson | null;
  /** "open" until somebody says otherwise. Time alone never changes it. */
  status: 'open' | 'completed' | 'incomplete' | 'cancelled';
  moved: boolean;
  deferrals: number;
  /** Lines are only ever added. */
  verifications: {
    result: 'completed' | 'incomplete' | 'deferred';
    note: string;
    byId: string;
    at: string;
    lessonId: string | null;
  }[];
}

export interface InterventionRow {
  id: string;
  level: number;
  kind: InterventionKind;
  plan: string;
  followUpOn: string;
  outcome: InterventionOutcome;
  note: string;
  startedById: string;
  startedAt: string;
  closedAt: string | null;
}

export interface GuardianContactRow {
  id: string;
  kind: 'information' | 'contact_request';
  message: string;
  answerBy: string;
  sentById: string;
  sentAt: string;
  /** The guardians who were verified when it was sent. Asked again whenever one of them reads. */
  toIds: string[];
  answers: { userId: string; at: string; note: string }[];
}

export interface GuardianMeetingRow {
  id: string;
  version: number;
  status: MeetingStatus;
  purpose: string;
  requestedById: string;
  requestedAt: string;
  date: string | null;
  startsAt: string | null;
  endsAt: string | null;
  place: string;
  invitedIds: string[];
  attendedIds: string[];
  answer: string;
  outcome: string;
  internalNote: string;
  followUp: string;
}

export interface CaseResolutionRow {
  outcome: ResolutionOutcome;
  reason: string;
  level: number;
  policyRevision: number;
  byId: string;
  at: string;
  reopened: { reason: string; byId: string; at: string } | null;
}

export interface IncidentCorrectionRow {
  id: string;
  status: 'requested' | 'approved' | 'rejected';
  reason: string;
  before: IncidentWords;
  after: IncidentWords;
  requestedById: string;
  requestedAt: string;
  decidedById: string | null;
  decidedAt: string | null;
  note: string;
}

export type CaseEventRow = Omit<CaseEvent, 'by'> & { byId: string };

/** What happened, in the words of the person who reported it. Corrections stand beside it. */
export interface IncidentRow {
  id: string;
  occurredOn: string;
  subjectId: string | null;
  lessonId: string | null;
  /** The name of the lesson then. A later routine does not change it. */
  lesson: LocalizedText | null;
  category: DisciplineCategory;
  description: string;
  evidence: DisciplineEvidence | null;
  reportedById: string;
  reportedAt: string;
}

/**
 * One case for each incident. The incident never changes; everything else is added to it. Class,
 * shift, campus and year follow from the section the student was in on the day of the incident.
 */
export interface DisciplineCaseRow {
  id: string;
  version: number;
  reference: string;
  studentId: string;
  enrollmentId: string;
  roll: number;
  sectionId: string;
  incident: IncidentRow;
  state: CaseState;
  level: number;
  reviewBy: string;
  tasks: CorrectiveTaskRow[];
  interventions: InterventionRow[];
  contacts: GuardianContactRow[];
  meetings: GuardianMeetingRow[];
  resolutions: CaseResolutionRow[];
  corrections: IncidentCorrectionRow[];
  /** Every step, oldest first. Nothing here is edited or removed. */
  events: CaseEventRow[];
}

export interface ClearanceRow {
  studentId: string;
  version: number;
  /** The active cases that were looked at. Another one asks for a new review. */
  basis: string;
  events: {
    kind: 'review_started' | 'cleared' | 'restricted' | 'overridden';
    at: string;
    byId: string;
    reason: string;
    policyRevision: number;
  }[];
}

/** What was sent under a key, in one fixed form, and the record it led to. */
export interface SentRequestRow {
  key: string;
  byId: string;
  print: string;
  recordId: string;
}

export interface DisciplineData {
  disciplineCases: DisciplineCaseRow[];
  clearances: ClearanceRow[];
  disciplineRequests: SentRequestRow[];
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

/** An appointment or a complaint. Its history only ever grows, and who answered stays inside. */
export interface GuardianRequestRow extends Omit<
  GuardianRequest,
  'child' | 'history' | 'mayWithdraw'
> {
  studentId: string;
  byId: string;
  history: (GuardianRequest['history'][number] & { byId: string })[];
}

export interface PortalData {
  guardianRequests: GuardianRequestRow[];
  familyRequests: SentRequestRow[];
}

export interface Dataset
  extends
    AcademicData,
    StudentData,
    PlanningData,
    TeachingData,
    DisciplineData,
    ExaminationData,
    FinanceData,
    InventoryData,
    AssetData,
    StaffData,
    PortalData,
    AiData,
    CommunicationData {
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
