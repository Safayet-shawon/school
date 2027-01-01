import type { AiDraftQuery, AiJobQuery } from '@/api/services/ai';
import type { queryFromAddress } from '@/shared/records/first-view';

export const jobKeys = ['tool', 'status'] as const;
export const draftKeys = ['tool', 'status'] as const;

type Address = ReturnType<typeof queryFromAddress>;
/** These lists have no search, so a "q" in the address says nothing. */
const plain = ({ q: _, ...rest }: Address & { q?: unknown }) => rest;
export const jobQueryOf = (address: Address) => plain(address) as AiJobQuery;
export const draftQueryOf = (address: Address) => plain(address) as AiDraftQuery;
