import { api } from '../client';
import type {
  Audience,
  CommunicationChannel,
  CommunicationDeliveryStatus,
  CommunicationNoticeChange,
  CommunicationNoticeCreation,
  CommunicationPreferences,
  CommunicationRetry,
  CommunicationSource,
  CommunicationStage,
  CommunicationStepInput,
  CommunicationTarget,
} from '../types';

interface Paging {
  q?: string;
  page: number;
  pageSize: number;
}
export interface CommunicationQuery extends Paging {
  stage?: CommunicationStage;
  audience?: Audience;
}
export interface DeliveryQuery extends Paging {
  status?: CommunicationDeliveryStatus;
  channel?: CommunicationChannel;
  source?: CommunicationSource;
  sourceId?: string;
}

const one = (noticeId: string) => ({ path: { noticeId } });

/** Notices from the first draft to the archive, and the simulated messages about them. */
export const communicationsService = {
  options: (signal?: AbortSignal) => api.get('/communications/options', { signal }),
  notices: (query: CommunicationQuery, signal?: AbortSignal) =>
    api.get('/communications/notices', { query, signal }),
  notice: (id: string, signal?: AbortSignal) =>
    api.get('/communications/notices/{noticeId}', { ...one(id), signal }),
  create: (body: CommunicationNoticeCreation) => api.post('/communications/notices', { body }),
  change: (id: string, body: CommunicationNoticeChange) =>
    api.put('/communications/notices/{noticeId}', { ...one(id), body }),
  step: (id: string, body: CommunicationStepInput) =>
    api.post('/communications/notices/{noticeId}/steps', { ...one(id), body }),
  reach: (body: CommunicationTarget, signal?: AbortSignal) =>
    api.post('/communications/reach', { body, signal }),
  deliveries: (query: DeliveryQuery, signal?: AbortSignal) =>
    api.get('/communications/deliveries', { query, signal }),
  retry: (body: CommunicationRetry) => api.post('/communications/deliveries/retry', { body }),
  preferences: (signal?: AbortSignal) => api.get('/me/communication-preferences', { signal }),
  savePreferences: (body: CommunicationPreferences) =>
    api.put('/me/communication-preferences', { body }),
};
