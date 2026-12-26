import type { RecordQuery } from '@/api/services/records';

export const pageSize = 10;

/** The list a page opens with. The server prepares exactly the same one. */
export const firstRecords = (filters: RecordQuery = {}): RecordQuery => ({
  page: 1,
  pageSize,
  status: 'active',
  ...filters,
});

/** A school has few years and terms, so one page of them is all of them. */
export const yearsView: RecordQuery = { page: 1, pageSize: 50 };
export const termsView = (yearId: string): RecordQuery => ({
  page: 1,
  pageSize: 50,
  status: 'active',
  yearId,
});
