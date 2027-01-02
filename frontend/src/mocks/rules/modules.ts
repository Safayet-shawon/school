import type { WorkspaceId } from '@/api/types';

/**
 * Addresses that belong to one module, whoever asks. Most requests are already refused because the
 * right is gone with the module. This is for those that start from a role or from a right of
 * another module: a family reading its fees, or accounts reading the invoices of suppliers.
 */
const areas: readonly (readonly [RegExp, WorkspaceId])[] = [
  [/^\/finance(\/|$)/, 'finance'],
  [/^\/me\/fees$/, 'finance'],
  [/^\/me\/children\/[^/]+\/(fees|payments)(\/|$)/, 'finance'],
  [/^\/(inventory|procurement|store)(\/|$)/, 'inventory'],
  [/^\/(hr|payroll|me\/staff)(\/|$)/, 'hr'],
  [/^\/assets(\/|$)/, 'campus'],
  [/^\/examinations(\/|$)/, 'examinations'],
  [/^\/me\/(examinations|results)$/, 'examinations'],
  [/^\/me\/children\/[^/]+\/results$/, 'examinations'],
  [/^\/me\/students\/[^/]+\/examinations(\/|$)/, 'examinations'],
];

export function moduleOfPath(pathname: string): WorkspaceId | null {
  const path = pathname.replace(/^.*?\/api\/v1/, '');
  return areas.find(([area]) => area.test(path))?.[1] ?? null;
}
