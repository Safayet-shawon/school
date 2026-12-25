import { api } from '../client';

export const notificationsService = {
  list: (signal?: AbortSignal) => api.get('/notifications', { signal }),
  markRead: (ids: string[]) => api.post('/notifications/read', { body: { ids } }),
};
