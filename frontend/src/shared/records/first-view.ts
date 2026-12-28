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

/** The first page of any other list, with only the filters that were set. */
export const firstPage = (filters: Record<string, string | number | undefined> = {}) => ({
  page: 1,
  pageSize,
  ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined)),
});

export type AddressKey = string;

/** The filters each list keeps in its address. The page and the server read the same ones. */
export const applicationKeys = [
  'status',
  'yearId',
  'classId',
  'shiftId',
  'campusId',
  'from',
  'to',
  'sort',
] as const;
export const studentKeys = [
  'yearId',
  'classId',
  'groupId',
  'sectionId',
  'shiftId',
  'campusId',
  'status',
  'registration',
  'guardian',
  'sort',
] as const;
export const guardianKeys = ['status'] as const;
export const guardianRequestKeys = ['kind', 'status'] as const;
export const promotionKeys = ['status'] as const;

/** Turns an address into the query of its list. Used by the server and the browser alike. */
export function queryFromAddress(
  read: (key: string) => string | null | undefined,
  keys: readonly AddressKey[],
) {
  const page = Number(read('page'));
  return firstPage({
    ...Object.fromEntries(keys.map((key) => [key, read(key) || undefined])),
    q: read('q')?.trim() || undefined,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  });
}

type Address = Record<string, string | string[] | undefined>;

/** The same for the address a page is asked for on the server. */
export const queryFromPage = (address: Address, keys: readonly AddressKey[]) =>
  queryFromAddress((key) => {
    const value = address[key];
    return Array.isArray(value) ? value[0] : value;
  }, keys);
