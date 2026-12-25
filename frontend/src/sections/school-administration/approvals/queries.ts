'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { approvalsService, type ApprovalQuery } from '@/api/services/approvals';
import type { Approval, ApprovalDecision, ApprovalPage } from '@/api/types';

export const useApprovals = (query: ApprovalQuery) =>
  useQuery({
    queryKey: queryKeys.approvals.list(query),
    queryFn: ({ signal }) => approvalsService.list(query, signal),
    placeholderData: keepPreviousData,
  });

interface Decision extends ApprovalDecision {
  approval: Approval;
}

const pendingPages = {
  queryKey: queryKeys.approvals.all,
  predicate: ({ queryKey }: { queryKey: readonly unknown[] }) =>
    (queryKey[1] as ApprovalQuery | undefined)?.status === 'pending',
};

/** The row leaves at once and comes back if the server refuses. */
export function useDecide() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ approval, ...decision }: Decision) =>
      approvalsService.decide(approval.id, decision),
    onMutate: async ({ approval }) => {
      await client.cancelQueries({ queryKey: queryKeys.approvals.all });
      const before = client.getQueriesData<ApprovalPage>(pendingPages);
      client.setQueriesData<ApprovalPage>(pendingPages, (page) =>
        page && page.items.some((item) => item.id === approval.id)
          ? {
              items: page.items.filter((item) => item.id !== approval.id),
              pageInfo: { ...page.pageInfo, total: page.pageInfo.total - 1 },
            }
          : page,
      );
      return { before };
    },
    onError: (_error, _decision, context) => {
      for (const [key, page] of context?.before ?? []) client.setQueryData(key, page);
    },
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.approvals.all }),
        client.invalidateQueries({ queryKey: queryKeys.dashboard.summary }),
        client.invalidateQueries({ queryKey: queryKeys.dashboard.activity }),
      ]),
  });
}
