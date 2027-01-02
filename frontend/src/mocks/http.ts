import { delay, HttpResponse } from 'msw';
import type { Permission, Problem, ProblemCode, Session, WorkspaceId } from '@/api/types';
import { demoCookies, type NetworkCondition } from '@/config/demo';
import { contextKey } from '@/platform/access/context';
import { can, canEverywhere } from '@/platform/access/permissions';
import { limits } from '@/shared/academic-planning/limits';
import { today } from './clock';
import { sessionFor } from './data/sessions';
import { changeDataset, readDataset } from './data/store';
import type { Dataset } from './data/types';
import { findInstitution } from './fixtures/institutions';
import { gated, modulesIn, siteIsOpen } from './platform/gate';
import { moduleOfPath } from './rules/modules';

export const url = (path: string) => `*/api/v1${path}`;

const latency: Record<NetworkCondition, number> = {
  normal: 220,
  slow: 2600,
  failing: 400,
  empty: 220,
};

export type Cookies = Record<string, string | undefined>;

export function problem(
  status: number,
  code: ProblemCode,
  title: string,
  fields?: Problem['fields'],
) {
  const body: Problem = { status, code, title, ...(fields ? { fields } : {}) };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

/** Problems found in a form. "duplicate" alone is a conflict; anything else needs correcting. */
export function fieldsProblem(fields: Record<string, string>) {
  const codes = Object.values(fields);
  return codes.every((code) => code === 'duplicate')
    ? problem(409, 'duplicate', 'Already used', fields)
    : problem(422, 'validation_failed', 'Something is missing or not correct', fields);
}

export interface Context {
  slug: string;
  owner: string | undefined;
  session: Session;
  /** The modules this school has open. */
  modules: readonly WorkspaceId[];
  empty: boolean;
  read: () => Dataset;
  change: <T>(change: (data: Dataset) => T) => T;
}

export const slugOf = (cookies: Cookies) => findInstitution(cookies[demoCookies.tenant]).slug;

/** Resolved from the saved memberships each time, so a change counts from the next request on. */
export function sessionOf(cookies: Cookies) {
  const [owner, slug] = [cookies[demoCookies.data], slugOf(cookies)];
  const session = sessionFor(
    (other) => readDataset(owner, other),
    slug,
    cookies[demoCookies.account],
    today(),
  );
  return session && gated(owner, slug, session);
}

/**
 * Applies the simulated network, then checks in order: signed in, the screen was
 * drawn for this person and institution, an active member here, the module the address
 * belongs to, and the permission.
 */
export async function open(
  { cookies, request }: { cookies: Cookies; request: Request },
  permission: Permission | null,
  { everywhere = true } = {},
): Promise<Context | Response> {
  const condition = (cookies[demoCookies.network] ?? 'normal') as NetworkCondition;
  await delay(process.env.NODE_ENV === 'test' ? 0 : (latency[condition] ?? latency.normal));
  if (condition === 'failing') return problem(503, 'server_error', 'Simulated outage');
  const session = sessionOf(cookies);
  if (!session) return problem(401, 'session_expired', 'Sign in again');
  const expected = request.headers.get('X-Expected-Context');
  if (expected && expected !== contextKey(session)) {
    return problem(409, 'context_changed', 'The person or institution has changed');
  }
  if (session.membership?.status !== 'active') {
    return problem(403, 'forbidden', 'Not an active member of this institution');
  }
  const slug = slugOf(cookies);
  const owner = cookies[demoCookies.data];
  const modules = modulesIn(owner, slug);
  const needed = moduleOfPath(new URL(request.url).pathname);
  if (needed && !modules.includes(needed)) {
    return problem(403, 'forbidden', `The module "${needed}" is not open at this institution`);
  }
  const holds = everywhere ? canEverywhere : can;
  if (permission && !holds(session, permission)) {
    return problem(403, 'forbidden', `Requires ${permission}`);
  }
  return {
    slug,
    owner,
    session,
    modules,
    empty: condition === 'empty',
    read: () => readDataset(owner, slug),
    change: (change) => changeDataset(owner, slug, change),
  };
}

export type PublicContext = Omit<Context, 'session' | 'modules'>;

/** For pages a family opens without an account. The school follows from the address, as always. */
export async function openPublic({ cookies }: { cookies: Cookies }) {
  const condition = (cookies[demoCookies.network] ?? 'normal') as NetworkCondition;
  await delay(process.env.NODE_ENV === 'test' ? 0 : (latency[condition] ?? latency.normal));
  if (condition === 'failing') return problem(503, 'server_error', 'Simulated outage');
  const slug = slugOf(cookies);
  const owner = cookies[demoCookies.data];
  if (!siteIsOpen(owner, slug)) return problem(403, 'forbidden', 'This institution is not open');
  return {
    slug,
    owner,
    empty: condition === 'empty',
    read: () => readDataset(owner, slug),
    change: (change) => changeDataset(owner, slug, change),
  } satisfies PublicContext as PublicContext;
}

export const queryOf = (request: Request) => new URL(request.url).searchParams;

const mostOnPage = 100;

/** Names every paging number that is no whole number from 1 to 999999. */
export function pagingProblems(request: Request) {
  const params = queryOf(request);
  const fields: Record<string, string> = {};
  for (const key of ['page', 'pageSize']) {
    const value = params.get(key);
    if (value !== null && !/^[1-9]\d{0,5}$/.test(value)) fields[key] = 'number';
  }
  return fields;
}

/** One page of a list. A number that means nothing is refused; MSW answers with what is thrown. */
export function paginate<T>(items: readonly T[], request: Request) {
  const wrong = pagingProblems(request);
  if (Object.keys(wrong).length > 0) throw fieldsProblem(wrong);
  const params = queryOf(request);
  const page = Number(params.get('page') ?? 1);
  const pageSize = Math.min(mostOnPage, Number(params.get('pageSize') ?? 20));
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    pageInfo: { page, pageSize, total: items.length },
  };
}

export const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

export const stale = () =>
  problem(409, 'stale_record', 'Someone changed this record after you opened it');
export const missing = () => problem(404, 'not_found', 'No such record');
export const outOfScope = () =>
  problem(403, 'forbidden', 'Outside the part of the school you manage');
export const reasonNeeded = () =>
  problem(422, 'validation_failed', 'A reason is required', { reason: 'required' });

/**
 * Refuses a reason, a note or a message that is no text or longer than the history keeps.
 * Asked once the caller may see the record and before anything changes. Whether the words may
 * be missing is for each rule to say.
 */
export function reasonProblem(value: unknown, field = 'reason') {
  const code = reasonCode(value);
  return code ? fieldsProblem({ [field]: code }) : null;
}

export function reasonCode(value: unknown) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return 'malformed';
  return value.length > limits.reason ? 'too_long' : null;
}

/** A reason as it is kept, or nothing when only spaces were sent. It is never cut to size. */
export const reasonOf = (value: unknown) => String(value ?? '').trim();
