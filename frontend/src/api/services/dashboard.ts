import { api } from '../client';
import type { CoverRequest, ShiftFilter } from '../types';

export const dashboardService = {
  summary: (signal?: AbortSignal) => api.get('/dashboard/summary', { signal }),
  schoolDay: (signal?: AbortSignal) => api.get('/dashboard/school-day', { signal }),
  attendance: (shift: ShiftFilter, signal?: AbortSignal) =>
    api.get('/dashboard/attendance', { query: { shift }, signal }),
  activity: (signal?: AbortSignal) => api.get('/activity', { signal }),
  assignCover: (body: CoverRequest) => api.post('/cover-assignments', { body }),
};
