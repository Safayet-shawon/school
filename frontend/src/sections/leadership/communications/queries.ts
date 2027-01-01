'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  communicationsService as service,
  type CommunicationQuery,
  type DeliveryQuery,
} from '@/api/services/communications';
import type { CommunicationTarget } from '@/api/types';
import { useQueryKeys } from '@/platform/workspace-context';

const useKeys = () => useQueryKeys().admin.leadership;
const steady = { placeholderData: keepPreviousData } as const;

export const useNoticeKey = (noticeId: string) => useKeys().one('notices', noticeId);

export function useOptions() {
  return useQuery({
    queryKey: useKeys().list('options', {}),
    queryFn: ({ signal }) => service.options(signal),
  });
}

export function useNoticeList(query: CommunicationQuery) {
  return useQuery({
    queryKey: useKeys().list('notices', query),
    queryFn: ({ signal }) => service.notices(query, signal),
    ...steady,
  });
}

export function useNotice(noticeId: string) {
  return useQuery({
    queryKey: useNoticeKey(noticeId),
    queryFn: ({ signal }) => service.notice(noticeId, signal),
  });
}

/** How many people a choice reaches. Counted again with every change of the choice. */
export function useReach(target: CommunicationTarget, enabled: boolean) {
  return useQuery({
    queryKey: useKeys().list('reach', target),
    queryFn: ({ signal }) => service.reach(target, signal),
    enabled,
    ...steady,
  });
}

export function useDeliveries(query: DeliveryQuery) {
  return useQuery({
    queryKey: useKeys().list('deliveries', query),
    queryFn: ({ signal }) => service.deliveries(query, signal),
    ...steady,
  });
}
