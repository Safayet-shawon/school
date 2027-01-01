'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import {
  aiService as service,
  type AiDraftQuery,
  type AiInsightQuery,
  type AiJobQuery,
  type AiPeriodQuery,
} from '@/api/services/ai';
import type { AiConversation, AiJob } from '@/api/types';
import { useQueryKeys } from '@/platform/workspace-context';
import { useRefreshAdmin } from '@/shared/records/reference';

export const useAiKeys = () => useQueryKeys().admin.ai;
const steady = { placeholderData: keepPreviousData } as const;

/** How often a page asks about work that is under way. The server decides when it is done. */
const askAgain = 900;
export const isRunning = (job: Pick<AiJob, 'status'> | null | undefined) =>
  job?.status === 'queued' || job?.status === 'processing';

export function useAiOverview() {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.overview,
    queryFn: ({ signal }) => service.overview(signal),
    refetchInterval: ({ state }) => (state.data?.jobs.some(isRunning) ? askAgain * 2 : false),
  });
}

export function useAiOptions() {
  const keys = useAiKeys();
  return useQuery({ queryKey: keys.options, queryFn: ({ signal }) => service.options(signal) });
}

export function useAiUsage() {
  const keys = useAiKeys();
  return useQuery({ queryKey: keys.usage, queryFn: ({ signal }) => service.usage(signal) });
}

export function useAiSettings(enabled: boolean) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.settings,
    queryFn: ({ signal }) => service.settings(signal),
    enabled,
  });
}

export function useAiJobs(query: AiJobQuery) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.jobs(query),
    queryFn: ({ signal }) => service.jobs(query, signal),
    refetchInterval: ({ state }) => (state.data?.items.some(isRunning) ? askAgain * 2 : false),
    ...steady,
  });
}

/** One job, asked about until it is over. What it changed is then read again everywhere. */
export function useAiJob(jobId: string) {
  const keys = useAiKeys();
  const query = useQuery({
    queryKey: keys.job(jobId),
    queryFn: ({ signal }) => service.job(jobId, signal),
    refetchInterval: ({ state }) => (isRunning(state.data) ? askAgain : false),
  });
  useAfterwards(isRunning(query.data));
  return query;
}

/** Reads the records again once something that was running is over. */
function useAfterwards(running: boolean) {
  const refresh = useRefreshAdmin();
  const before = useRef(running);
  useEffect(() => {
    if (before.current && !running) void refresh();
    before.current = running;
  }, [running, refresh]);
}

export function useAiDrafts(query: AiDraftQuery) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.drafts(query),
    queryFn: ({ signal }) => service.drafts(query, signal),
    ...steady,
  });
}

export function usePaperDraft(id: string) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.draft(id),
    queryFn: ({ signal }) => service.paper(id, signal),
  });
}

export function useLessonDraft(id: string) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.draft(id),
    queryFn: ({ signal }) => service.lesson(id, signal),
  });
}

export function useReportDraft(id: string) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.draft(id),
    queryFn: ({ signal }) => service.report(id, signal),
  });
}

/** Figures of another class never stand under the name of this one, so nothing is kept. */
export function useAiInsights(query: AiInsightQuery | null) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.insights(query!),
    queryFn: ({ signal }) => service.insights(query!, signal),
    enabled: query !== null,
  });
}

export function useAiSupport(query: AiPeriodQuery | null) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.support(query!),
    queryFn: ({ signal }) => service.support(query!, signal),
    enabled: query !== null,
  });
}

export const conversationsPerPage = 20;
export function useAiConversations(page: number) {
  const keys = useAiKeys();
  return useQuery({
    queryKey: keys.conversations(page),
    queryFn: ({ signal }) =>
      service.conversations({ page, pageSize: conversationsPerPage }, signal),
    ...steady,
  });
}

const isAnswering = (conversation: AiConversation | undefined) =>
  conversation?.messages.some(({ job }) => isRunning(job)) ?? false;

export function useAiConversation(id: string) {
  const keys = useAiKeys();
  const query = useQuery({
    queryKey: keys.conversation(id),
    queryFn: ({ signal }) => service.conversation(id, signal),
    refetchInterval: ({ state }) => (isAnswering(state.data) ? askAgain : false),
  });
  useAfterwards(isAnswering(query.data));
  return query;
}
