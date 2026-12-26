import type { RecordQuery } from '@/api/services/records';

export const pageSize = 10;

/** The list a page opens with. The server prepares exactly the same one. */
export const firstRecords = (filters: RecordQuery = {}): RecordQuery => ({
  page: 1,
  pageSize,
  status: 'active',
  ...filters,
});
