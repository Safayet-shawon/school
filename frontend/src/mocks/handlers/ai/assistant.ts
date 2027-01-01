import { http, HttpResponse } from 'msw';
import type {
  AiAnswerReport,
  AiConversation,
  AiConversationSummary,
  AiMessage,
  AiQuestion,
  Session,
} from '@/api/types';
import { clock } from '../../clock';
import { reachOf } from '../../data/ai/access';
import { intentOf, noAnswer, permissionsFor } from '../../data/ai/assistant';
import type { AiConversationRow, AiMessageRow } from '../../data/ai/types';
import type { Dataset } from '../../data/types';
import { missing, nextId, paginate, url } from '../../http';
import { costs } from '../../rules/ai-jobs';
import { aiShapes as shapes } from '../../rules/ai-shapes';
import { conflict } from '../exam-commands';
import { periodProblem } from './checks';
import {
  addJob,
  addReportDraft,
  aiChange,
  conversationOf,
  findDraft,
  nobody,
  beginAi,
  settled,
  toolNames,
  tooMany,
} from './engine';
import { jobView } from './jobs';
import { reportDraftView } from './reports';

const permissions = ['ai.assistant'] as const;
const mostMessages = 50;
const titleLength = 80;

/** Whether the answer was made for the rights somebody has now. Otherwise it is not shown again. */
const stillAllowed = (session: Session, message: AiMessageRow) =>
  message.reach === reachOf(session, permissionsFor(message.intent));

function messageView(data: Dataset, session: Session, message: AiMessageRow): AiMessage {
  const job = data.aiJobs.find((row) => row.id === message.jobId);
  const { answer } = message;
  const allowed = answer && stillAllowed(session, message);
  const draft = findDraft(data, session, answer?.draftId);
  return {
    id: message.id,
    at: message.at,
    question: message.question,
    job: job ? jobView(job) : null,
    answer: !answer
      ? null
      : allowed
        ? { ...answer, draftId: draft && draft.status !== 'discarded' ? draft.id : null }
        : noAnswer('not_permitted', message.intent, message),
  };
}

const conversationView = (
  data: Dataset,
  session: Session,
  row: AiConversationRow,
): AiConversation => ({
  id: row.id,
  title: row.title,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  messages: row.messages.map((message) => messageView(data, session, message)),
});

/** The question is kept as words. What is looked up is one of four fixed reports, or nothing. */
function ask(data: Dataset, session: Session, row: AiConversationRow, body: AiQuestion) {
  const question = body.question.trim();
  const intent = intentOf(question, body.intent);
  const message: AiMessageRow = {
    id: nextId(data, 'aim'),
    at: clock.now,
    question,
    intent,
    from: body.from,
    to: body.to,
    jobId: '',
    answer: null,
    reach: '',
  };
  row.messages.push(message);
  row.updatedAt = clock.now;
  message.jobId = addJob(data, session, {
    work: {
      tool: 'assistant',
      kind: 'answer',
      conversationId: row.id,
      messageId: message.id,
    },
    title: toolNames.assistant,
    // An answer that only says "this is not available" is not charged.
    credits: intent ? costs.assistant : 0,
  }).id;
}

const mayAsk = (data: Dataset, session: Session, { from, to }: AiQuestion) =>
  periodProblem(from, to) ??
  (tooMany(data, session) ? { fields: { job: 'too_many_running' } } : null);

export const aiAssistantHandlers = [
  http.get(url('/ai/conversations'), async (info) => {
    const context = await beginAi(info, permissions);
    if (context instanceof Response) return context;
    const { session } = context;
    const data = settled(context);
    const rows = context.empty
      ? []
      : data.aiConversations.filter((row) => conversationOf(data, session, row.id));
    const items = rows
      .map(({ id, title, updatedAt, messages }): AiConversationSummary => ({
        id,
        title,
        updatedAt,
        messages: messages.length,
      }))
      .sort(
        (a, b) =>
          b.updatedAt.localeCompare(a.updatedAt) ||
          b.id.localeCompare(a.id, 'en', { numeric: true }),
      );
    return HttpResponse.json(paginate(items, info.request));
  }),

  http.get(url('/ai/conversations/:conversationId'), async (info) => {
    const context = await beginAi(info, permissions);
    if (context instanceof Response) return context;
    const data = settled(context);
    const row = conversationOf(data, context.session, info.params.conversationId);
    return row ? HttpResponse.json(conversationView(data, context.session, row)) : missing();
  }),

  aiChange<AiQuestion, object>({
    path: '/ai/conversations',
    permissions,
    shape: shapes.question,
    find: nobody,
    refusal: ({ data, session, body }) => mayAsk(data, session, body),
    run: ({ data, session, body }) => {
      const row: AiConversationRow = {
        id: nextId(data, 'aic'),
        ownerId: session.user.id,
        title: body.question.trim().slice(0, titleLength),
        createdAt: clock.now,
        updatedAt: clock.now,
        messages: [],
      };
      data.aiConversations.push(row);
      ask(data, session, row, body);
      return row.id;
    },
    view: ({ data, session }, id) => {
      const row = conversationOf(data, session, id);
      return row ? conversationView(data, session, row) : missing();
    },
    status: 201,
  }),

  aiChange<AiQuestion, AiConversationRow>({
    path: '/ai/conversations/:conversationId/messages',
    permissions,
    shape: shapes.question,
    find: (data, session, { conversationId }) => conversationOf(data, session, conversationId),
    refusal: ({ data, session, row, body }) =>
      row.messages.length >= mostMessages
        ? { fields: { conversation: 'full' } }
        : mayAsk(data, session, body),
    run: ({ data, session, row, body }) => ask(data, session, row, body),
    view: ({ data, session, row }) => conversationView(data, session, row),
    status: 201,
  }),

  /* A draft for the leadership. It costs nothing, because it only arranges the answer. */
  aiChange<AiAnswerReport, { conversation: AiConversationRow; message: AiMessageRow }>({
    path: '/ai/conversations/:conversationId/messages/:messageId/report',
    permissions,
    shape: shapes.answerReport,
    find: (data, session, { conversationId, messageId }) => {
      const conversation = conversationOf(data, session, conversationId);
      const message = conversation?.messages.find((item) => item.id === messageId);
      return conversation && message ? { conversation, message } : undefined;
    },
    run: ({ data, session, row: { message } }) => {
      const { answer } = message;
      if (answer?.status !== 'answered' || !stillAllowed(session, message)) {
        return conflict('answer', 'not_answered');
      }
      const before = findDraft(data, session, answer.draftId);
      if (before && before.status !== 'discarded') return conflict('answer', 'has_report');
      const draft = addReportDraft(
        data,
        session,
        {
          tool: 'management_report',
          title: answer.title,
          from: answer.from,
          to: answer.to,
          studentId: null,
          sectionId: null,
          figures: answer.figures,
          sources: answer.sources,
          intent: answer.intent,
          reach: message.reach,
        },
        [
          { key: 'summary', text: answer.summary },
          { key: 'follow_up', text: { en: '', bn: '' } },
          { key: 'comment', text: { en: '', bn: '' } },
        ],
      );
      answer.draftId = draft.id;
      return draft.id;
    },
    view: ({ data, session }, id) => {
      const draft = findDraft(data, session, id);
      return draft?.tool === 'management_report'
        ? reportDraftView(data, session, draft)
        : missing();
    },
    status: 201,
  }),
];
