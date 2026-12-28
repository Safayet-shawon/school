'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { guardianRequestsService } from '@/api/services/portal';
import { useQueryKeys } from '@/platform/workspace-context';

export function useOwnRequests() {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.own.requests,
    queryFn: ({ signal }) => guardianRequestsService.own(signal),
  });
}

/** Sends one change and reads the list again, also after a refusal: something was different. */
export function useRequestChange<Value, Answer>(send: (value: Value) => Promise<Answer>) {
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useMutation({
    mutationFn: send,
    onSettled: () => client.invalidateQueries({ queryKey: keys.own.requests }),
  });
}
