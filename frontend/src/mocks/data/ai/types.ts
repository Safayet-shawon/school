import type {
  AiAssistantAnswer,
  AiFigure,
  AiIntent,
  AiJobKind,
  AiLessonConfig,
  AiLessonContent,
  AiPaperConfig,
  AiPaperItem,
  AiReportConfig,
  AiReportSection,
  AiSettings,
  AiSource,
  AiTool,
  LocalizedText,
} from '@/api/types';
import type { SentRequestRow } from '../types';

/** What a job was asked for. It names records and never copies them. */
export type AiWork =
  | { tool: 'question_paper'; kind: 'generation'; config: AiPaperConfig }
  | { tool: 'question_paper'; kind: 'question_regeneration'; draftId: string; itemId: string }
  | { tool: 'lesson_plan'; kind: 'generation'; config: AiLessonConfig }
  | { tool: 'lesson_plan'; kind: 'regeneration'; draftId: string }
  | { tool: 'guardian_report'; kind: 'generation'; config: AiReportConfig }
  | { tool: 'assistant'; kind: 'answer'; conversationId: string; messageId: string };

export interface AiJobRow {
  id: string;
  ownerId: string;
  tool: AiTool;
  kind: AiJobKind;
  title: LocalizedText;
  work: AiWork;
  credits: number;
  /** The month the credits belong to, by the clock of the school. */
  month: string;
  createdAt: string;
  updatedAt: string;
  attempt: number;
  /** When this attempt began, in milliseconds of the server. Everything else follows from it. */
  startedMs: number;
  /** How this attempt ends, decided when it begins. */
  ending: 'completes' | 'fails' | 'times_out';
  /** Ended by a person, by a limit, or written down after it was over. */
  closed: null | 'completed' | 'cancelled' | 'limit_reached' | 'no_access';
  draftIds: string[];
}

export interface AiItemRow extends Omit<AiPaperItem, 'hasAnswer' | 'questionId'> {
  /** The place of the right option. Only for multiple choice. */
  correct: number | null;
  answer: string;
  guideline: string;
}

export interface AiPaperContentRow {
  title: string;
  minutes: number;
  instructions: string;
  sections: { id: string; title: string; instructions: string; items: AiItemRow[] }[];
}

interface DraftBase<Content> {
  id: string;
  version: number;
  ownerId: string;
  status: 'draft' | 'reviewed' | 'handed_over' | 'published' | 'discarded';
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  content: Content;
  versions: {
    number: number;
    at: string;
    reason: 'generated' | 'edited' | 'answers' | 'regenerated' | 'restored';
    content: Content;
  }[];
  runningJobId: string | null;
  /** How often something in it was written again, so that the next text is another one. */
  rounds: number;
}

export interface AiPaperDraftRow extends DraftBase<AiPaperContentRow> {
  tool: 'question_paper';
  config: AiPaperConfig;
  /** Which question of the bank an item became. It is never added a second time. */
  questionIds: Record<string, string>;
  paperId: string | null;
}

export interface AiLessonDraftRow extends DraftBase<AiLessonContent> {
  tool: 'lesson_plan';
  config: AiLessonConfig;
  lessonPlanId: string | null;
}

export interface AiReportDraftRow extends DraftBase<AiReportSection[]> {
  tool: 'guardian_report' | 'management_report';
  title: LocalizedText;
  from: string;
  to: string;
  studentId: string | null;
  sectionId: string | null;
  /** The facts the words rest on. They are compared with the records before publication. */
  figures: AiFigure[];
  sources: AiSource[];
  /** What an answer was allowed to see when this was written. */
  intent: AiIntent | null;
  reach: string;
  publication: { publishedAt: string; recipients: number } | null;
}

export type AiDraftRow = AiPaperDraftRow | AiLessonDraftRow | AiReportDraftRow;

export interface AiMessageRow {
  id: string;
  at: string;
  question: string;
  intent: AiIntent | null;
  from: string;
  to: string;
  jobId: string;
  answer: AiAssistantAnswer | null;
  /** The part of the school the answer was made for. With another part it is no longer shown. */
  reach: string;
}

export interface AiConversationRow {
  id: string;
  ownerId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiMessageRow[];
}

export interface AiData {
  aiSettings: AiSettings;
  aiJobs: AiJobRow[];
  aiDrafts: AiDraftRow[];
  aiConversations: AiConversationRow[];
  aiRequests: SentRequestRow[];
}
