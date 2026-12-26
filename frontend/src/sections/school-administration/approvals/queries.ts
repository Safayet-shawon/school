'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { approvalsService, type ApprovalQuery } from '@/api/services/approvals';
import type { QueryKeys } from '@/api/query-keys';
import type { Approval, ApprovalDecision, ApprovalPage } from '@/api/types';
import { useQueryKeys } from '@/platform/workspace-context';

export const useApprovals = (query: ApprovalQuery) => {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.approvals.list(query),
    queryFn: ({ signal }) => approvalsService.list(query, signal),
    placeholderData: keepPreviousData,
  });
};

interface Decision extends ApprovalDecision {
  approval: Approval;
}

const pendingPages = (keys: QueryKeys) => ({
  queryKey: keys.approvals.all,
  predicate: ({ queryKey }: { queryKey: readonly unknown[] }) =>
    (queryKey[2] as ApprovalQuery | undefined)?.status === 'pending',
});

/** The row leaves at once and comes back if the server refuses. */
export function useDecide() {
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useMutation({
    mutationFn: ({ approval, ...decision }: Decision) =>
      approvalsService.decide(approval.id, decision),
    onMutate: async ({ approval }) => {
      await client.cancelQueries({ queryKey: keys.approvals.all });
      const before = client.getQueriesData<ApprovalPage>(pendingPages(keys));
      client.setQueriesData<ApprovalPage>(pendingPages(keys), (page) =>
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
        client.invalidateQueries({ queryKey: keys.approvals.all }),
        client.invalidateQueries({ queryKey: keys.dashboard.summary }),
        client.invalidateQueries({ queryKey: keys.dashboard.activity }),
      ]),
  });
}
