'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { noticesService, type NoticeQuery } from '@/api/services/notices';
import { noticeViewFor } from './first-view';
import { useCan, useQueryKeys } from '@/platform/workspace-context';

export const useNotices = (paging: Omit<NoticeQuery, 'view'>) => {
  const keys = useQueryKeys();
  const query = { view: noticeViewFor(useCan()('notices.publish')), ...paging };
  return useQuery({
    queryKey: keys.notices.list(query),
    queryFn: ({ signal }) => noticesService.list(query, signal),
    placeholderData: keepPreviousData,
  });
};

export function usePublishNotice() {
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useMutation({
    mutationFn: noticesService.publish,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: keys.notices.all }),
        client.invalidateQueries({ queryKey: keys.dashboard.activity }),
      ]),
  });
}
