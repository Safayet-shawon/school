'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api/query-keys';
import { noticesService, type NoticeQuery } from '@/api/services/notices';

export const useNotices = (query: NoticeQuery) =>
  useQuery({
    queryKey: queryKeys.notices.list(query),
    queryFn: ({ signal }) => noticesService.list(query, signal),
    placeholderData: keepPreviousData,
  });

export function usePublishNotice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: noticesService.publish,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.notices.all }),
        client.invalidateQueries({ queryKey: queryKeys.dashboard.activity }),
      ]),
  });
}
