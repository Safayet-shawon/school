import { api } from '../client';
import type { NoticeDraft } from '../types';

export interface NoticeQuery {
  view: 'received' | 'managed';
  page: number;
  pageSize: number;
}

export const noticesService = {
  list: (query: NoticeQuery, signal?: AbortSignal) => api.get('/notices', { query, signal }),
  publish: (body: NoticeDraft) => api.post('/notices', { body }),
};
