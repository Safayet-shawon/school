import type { Session } from '@/api/types';
import type { SentRequestRow } from './data/types';
import { problem } from './http';

/** One fixed form of a request: keys in order and words trimmed, so only the meaning counts. */
function canonical(value: unknown): unknown {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  return Object.entries(value)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => [key, canonical(item)]);
}

/** Whether two records say the same, in whatever order their parts were written. */
export const sameContent = (one: unknown, other: unknown) =>
  JSON.stringify(canonical(one)) === JSON.stringify(canonical(other));

/** What was asked for, where and with which words. A saved print never changes afterwards. */
export const printOf = (request: Request, body: unknown) =>
  JSON.stringify([new URL(request.url).pathname, canonical(body)]);

export const bodyForPrint = (request: Request): Promise<unknown> =>
  request
    .clone()
    .json()
    .catch(() => null);

/** The record an earlier request with this key led to, or a refusal when it said something else. */
export function sentBefore(
  sentRequests: readonly SentRequestRow[],
  session: Session,
  key: string,
  print: string,
) {
  const sent = sentRequests.find((row) => row.key === key);
  if (!sent) return undefined;
  return sent.byId === session.user.id && sent.print === print
    ? sent.recordId
    : problem(409, 'conflict', 'Not possible in the present state of this record', {
        submissionKey: 'used_for_other_content',
      });
}
