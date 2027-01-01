import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type { AiDraftQuery, AiJobQuery } from '@/api/services/ai';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server prepares for the AI pages. The answers of a paper are never among it. */
export function aiReads(session: Session) {
  const all = queryKeys(cacheContext(session));
  const keys = all.admin.ai;
  const read = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey,
    queryFn,
  });
  const path = (draftId: string) => ({ path: { draftId } });
  return {
    overview: read(keys.overview, () => serverGet('/ai/overview')),
    options: read(keys.options, () => serverGet('/ai/options')),
    usage: read(keys.usage, () => serverGet('/ai/usage')),
    settings: read(keys.settings, () => serverGet('/ai/settings')),
    jobs: (query: AiJobQuery) => read(keys.jobs(query), () => serverGet('/ai/jobs', { query })),
    drafts: (query: AiDraftQuery) =>
      read(keys.drafts(query), () => serverGet('/ai/drafts', { query })),
    paper: (id: string) =>
      read(keys.draft(id), () => serverGet('/ai/paper-drafts/{draftId}', path(id))),
    lesson: (id: string) =>
      read(keys.draft(id), () => serverGet('/ai/lesson-drafts/{draftId}', path(id))),
    report: (id: string) =>
      read(keys.draft(id), () => serverGet('/ai/report-drafts/{draftId}', path(id))),
    published: (studentId: string) =>
      read(all.own.childAiReports(studentId), () =>
        serverGet('/me/children/{studentId}/ai-reports', { path: { studentId } }),
      ),
    conversations: read(keys.conversations(1), () =>
      serverGet('/ai/conversations', { query: { page: 1, pageSize: 20 } }),
    ),
    conversation: (conversationId: string) =>
      read(keys.conversation(conversationId), () =>
        serverGet('/ai/conversations/{conversationId}', { path: { conversationId } }),
      ),
  };
}
