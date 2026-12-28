import type {
  AdmitCard,
  ComponentMark,
  ExamConfig,
  ExamPolicy,
  ExamSessionInput,
  ExamType,
  PaperSectionInput,
  PaperStatus,
  QuestionContent,
  QuestionStatus,
  Seat,
  SeatingRoom,
  StudentResult,
} from '@/api/types';
import type { SentRequestRow } from './types';

/** One line of a history. Nothing edits or removes one. */
export interface ExamEventRow {
  id: string;
  at: string;
  byId: string;
  kind: string;
  reason: string;
}

export interface ScheduleVersionRow {
  version: number;
  publishedAt: string;
  byId: string;
  reason: string;
  sessions: ExamSessionInput[];
}

/** Results as they were published. A later change of marks, students or rules never reaches it. */
export interface ResultVersionRow {
  version: number;
  publishedAt: string;
  byId: string;
  reason: string;
  correctionId: string | null;
  policy: ExamPolicy;
  config: ExamConfig;
  students: StudentResult[];
}

export interface ExamRow {
  id: string;
  version: number;
  reference: string;
  config: ExamConfig;
  cancelled: boolean;
  /** The schedule as it is being prepared. Only a published version counts for anybody else. */
  sessions: ExamSessionInput[];
  schedules: ScheduleVersionRow[];
  results: ResultVersionRow[];
  createdById: string;
  events: ExamEventRow[];
}

export interface MarksEntryRow {
  studentId: string;
  roll: number;
  components: ComponentMark[];
}

/** What a teacher handed in, word for word. Every submission is kept, also a returned one. */
export interface SubmissionRow {
  round: number;
  at: string;
  byId: string;
  entries: MarksEntryRow[];
}

export interface AdjustmentRow {
  id: string;
  version: number;
  /** The submission it is about. It says nothing about a later one. */
  round: number;
  status: 'proposed' | 'approved' | 'rejected';
  studentId: string;
  componentId: string;
  before: ComponentMark;
  after: ComponentMark;
  reason: string;
  byId: string;
  at: string;
  decidedById: string | null;
  decidedAt: string | null;
  note: string;
}

/** The marks of one section in one subject of one examination. */
export interface MarksRegisterRow {
  id: string;
  version: number;
  examId: string;
  examSubjectId: string;
  sectionId: string;
  teacherId: string | null;
  state: 'not_started' | 'draft' | 'submitted' | 'verified' | 'approved';
  /** What is being typed. After a submission the submission counts. */
  draft: MarksEntryRow[];
  submissions: SubmissionRow[];
  adjustments: AdjustmentRow[];
  verifiedById: string | null;
  approvals: { byId: string; at: string }[];
  returned: string | null;
  events: ExamEventRow[];
}

export interface ResultCorrectionRow {
  id: string;
  version: number;
  status: 'requested' | 'approved' | 'rejected';
  examId: string;
  resultVersion: number;
  newVersion: number | null;
  studentId: string;
  sectionId: string;
  examSubjectId: string;
  componentId: string;
  before: ComponentMark;
  after: ComponentMark;
  reason: string;
  requestedById: string;
  requestedAt: string;
  decisions: { byId: string; at: string; decision: 'approved' | 'rejected'; note: string }[];
}

export interface SeatingRow {
  id: string;
  version: number;
  examId: string;
  sessionId: string;
  rooms: SeatingRoom[];
  seats: Seat[];
  published: {
    version: number;
    publishedAt: string;
    byId: string;
    reason: string;
    rooms: SeatingRoom[];
    seats: Seat[];
  }[];
}

export interface DutyRow {
  id: string;
  version: number;
  status: 'draft' | 'published' | 'replaced' | 'cancelled';
  examId: string;
  sessionId: string;
  roomId: string;
  staffId: string;
  events: ExamEventRow[];
}

export interface AdmitCardRow extends Omit<AdmitCard, 'by'> {
  examId: string;
  studentId: string;
  byId: string;
}

export interface QuestionRow {
  id: string;
  version: number;
  status: QuestionStatus;
  authorId: string;
  /** The newest first. A paper names the revision it uses. */
  revisions: { revision: number; at: string; byId: string; content: QuestionContent }[];
}

export interface PaperContentRow {
  examId: string;
  examSubjectId: string;
  title: string;
  minutes: number;
  instructions: string;
  sections: PaperSectionInput[];
}

export interface PaperRow {
  id: string;
  version: number;
  reference: string;
  revision: number;
  status: PaperStatus;
  authorId: string;
  updatedAt: string;
  content: PaperContentRow;
  /** Which revision of each question belongs to it, fixed when the paper goes to review. */
  pinned: { questionId: string; revision: number }[];
  returned: string | null;
  submittedById: string | null;
  earlier: {
    revision: number;
    status: PaperStatus;
    at: string;
    byId: string;
    content: PaperContentRow;
    pinned: PaperRow['pinned'];
  }[];
  /** Everybody who opened the paper or its answers for printing. */
  access: ExamEventRow[];
  events: ExamEventRow[];
}

export interface ExaminationData {
  examTypes: ExamType[];
  exams: ExamRow[];
  marksRegisters: MarksRegisterRow[];
  resultCorrections: ResultCorrectionRow[];
  seating: SeatingRow[];
  duties: DutyRow[];
  admitCards: AdmitCardRow[];
  questions: QuestionRow[];
  papers: PaperRow[];
  examRequests: SentRequestRow[];
}
