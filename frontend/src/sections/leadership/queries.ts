'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  leadershipService as service,
  type ApprovalCentreQuery,
  type LeadershipQuery,
} from '@/api/services/leadership';
import type { ApprovalCentreItem, LeadershipArea } from '@/api/types';
import { useQueryKeys } from '@/platform/workspace-context';
import { approvalId } from './views';

const useKeys = () => useQueryKeys().admin.leadership;

/** The old figures stay in sight while the next period is counted. */
const steady = { placeholderData: keepPreviousData } as const;

export function useOverview(query: LeadershipQuery, enabled: boolean) {
  return useQuery({
    queryKey: useKeys().list('overview', query),
    queryFn: ({ signal }) => service.overview(query, signal),
    enabled,
    ...steady,
  });
}

export function useReport(area: LeadershipArea, query: LeadershipQuery, enabled: boolean) {
  return useQuery({
    queryKey: useKeys().list(`report:${area}`, query),
    queryFn: ({ signal }) => service.report(area, query, signal),
    enabled,
    ...steady,
  });
}

export function useApprovals(query: ApprovalCentreQuery) {
  return useQuery({
    queryKey: useKeys().list('approvals', query),
    queryFn: ({ signal }) => service.approvals(query, signal),
    ...steady,
  });
}

export function useApproval(item: Pick<ApprovalCentreItem, 'kind' | 'id'>, enabled: boolean) {
  return useQuery({
    queryKey: useKeys().one('approvals', approvalId(item)),
    queryFn: ({ signal }) => service.approval(item.kind, item.id, signal),
    enabled,
  });
}
