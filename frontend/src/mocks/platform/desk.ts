import { delay, http, HttpResponse, type DefaultBodyType } from 'msw';
import type {
  Institution,
  PlatformAuditEntry,
  PlatformChange,
  PlatformPermission,
  Session,
} from '@/api/types';
import { demoCookies } from '@/config/demo';
import { contextKey } from '@/platform/access/context';
import { canOnPlatform } from '@/platform/access/permissions';
import { reachesTenant } from '@/platform/saas/access';
import { clock, today } from '../clock';
import { changePlatform, readPlatform } from '../data/store';
import { missing, paginate, problem, sessionOf, stale, url, type Cookies } from '../http';
import { bodyAs, type Check } from '../rules/shape';
import { bodyForPrint, printOf, sentBefore } from '../sent-requests';
import { publicRecord } from './gate';
import type { PlatformData, TenantRow } from './types';

type Info = { cookies: Cookies; request: Request; params: object };

/** One operator at work: who it is, what they reach, and the records of Zerosoft26. */
export interface Desk {
  data: PlatformData;
  session: Session;
  request: Request;
  params: Record<string, string>;
  me: string;
  empty: boolean;
  today: string;
  may: (permission: PlatformPermission) => boolean;
  /** Whether this operator looks after the institution. Everything else is as if it did not exist. */
  sees: (tenantId: string) => boolean;
  tenants: TenantRow[];
  /** The public record of a school that keeps it itself. */
  record: (tenant: TenantRow) => Institution | null;
}

interface Opened {
  session: Session;
  owner: string | undefined;
  empty: boolean;
  desk: (data: PlatformData) => Desk;
}

/**
 * The door to the platform. It is not the door of a school: a membership, whatever its role, is
 * never looked at here, just as a school never looks at the rights of an operator.
 */
async function openPlatform(
  info: Info,
  permission: PlatformPermission | null,
): Promise<Opened | Response> {
  const { cookies, request } = info;
  const condition = cookies[demoCookies.network] ?? 'normal';
  await delay(process.env.NODE_ENV === 'test' ? 0 : condition === 'slow' ? 2600 : 180);
  if (condition === 'failing') return problem(503, 'server_error', 'Simulated outage');
  const session = sessionOf(cookies);
  if (!session) return problem(401, 'session_expired', 'Sign in again');
  const expected = request.headers.get('X-Expected-Context');
  if (expected && expected !== contextKey(session)) {
    return problem(409, 'context_changed', 'The person or institution has changed');
  }
  if (!session.platform) return problem(403, 'forbidden', 'Only for Zerosoft26 operators');
  if (permission && !canOnPlatform(session, permission)) {
    return problem(403, 'forbidden', `Requires ${permission}`);
  }
  const owner = cookies[demoCookies.data];
  const { platform } = session;
  const records = new Map<string, Institution>();
  return {
    session,
    owner,
    empty: condition === 'empty',
    desk: (data) => {
      const sees = (id: string) => reachesTenant(platform, id);
      return {
        data,
        session,
        request,
        params: info.params as Record<string, string>,
        me: session.user.id,
        empty: condition === 'empty',
        today: today(),
        may: (wanted) => canOnPlatform(session, wanted),
        sees,
        tenants: data.tenants.filter((tenant) => sees(tenant.id)),
        record: ({ hasSite, slug }) => {
          if (!hasSite) return null;
          const known = records.get(slug) ?? publicRecord(owner, slug);
          records.set(slug, known);
          return known;
        },
      };
    },
  };
}

export const reading = (
  path: string,
  permission: PlatformPermission | null,
  answer: (desk: Desk) => DefaultBodyType | Response,
) =>
  http.get(url(path), async (info) => {
    const opened = await openPlatform(info, permission);
    if (opened instanceof Response) return opened;
    const result = answer(opened.desk(readPlatform(opened.owner)));
    return result instanceof Response ? result : HttpResponse.json(result);
  });

interface Command<Body, Row> {
  method?: 'post' | 'put';
  path: string;
  /** Answers that something new exists. */
  creates?: boolean;
  permission: PlatformPermission;
  shape: Record<string, Check>;
  /** The record it is about, if this operator may see it. Left out when something new is made. */
  find?: (desk: Desk) => (Row & { id: string; version: number }) | undefined;
  /** Why it is not possible now. Told before anything about versions. */
  refusal?: (desk: Desk, body: Body, row: Row) => Response | null | undefined;
  /** Does it. Gives back the ID of a new record, or a refusal, and then nothing is saved. */
  run: (desk: Desk, body: Body, row: Row) => Response | string | void;
  view: (desk: Desk, id: string) => DefaultBodyType;
}

/**
 * One change, always in the same order: the permission, the shape of the request, the record within
 * reach, whether the same request came before, whether it is possible, whether somebody else changed
 * the record, and only then the change. A refusal saves nothing.
 */
export function command<Body extends object, Row = undefined>(setup: Command<Body, Row>) {
  const { path, permission, shape, find, refusal, run, view } = setup;
  return http[setup.method ?? 'post'](url(path), async (info) => {
    const opened = await openPlatform(info, permission);
    if (opened instanceof Response) return opened;
    const print = printOf(info.request, await bodyForPrint(info.request));
    const body = await bodyAs<Body & { submissionKey: string; version?: number }>(
      info.request,
      shape,
    );
    if (body instanceof Response) return body;
    return changePlatform(opened.owner, (data) => {
      const desk = opened.desk(data);
      const row = find?.(desk);
      if (find && !row) return missing();
      const status = setup.creates ? 201 : 200;
      const before = sentBefore(data.requests, opened.session, body.submissionKey, print);
      if (before instanceof Response) return before;
      if (before) return HttpResponse.json(view(desk, before), { status });
      const no = refusal?.(desk, body, row as Row);
      if (no) return no;
      if (row && 'version' in shape && body.version !== row.version) return stale();
      const result = run(desk, body, row as Row);
      if (result instanceof Response) return result;
      const recordId = result ?? row!.id;
      data.requests.push({ key: body.submissionKey, byId: desk.me, print, recordId });
      return HttpResponse.json(view(desk, recordId), { status });
    });
  });
}

export const conflict = (field: string, code: string) =>
  problem(409, 'conflict', 'Not possible in the present state of this record', { [field]: code });

export const newId = (data: PlatformData, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

/** One page of a list, newest or best first as it comes. */
export const pageOf = <Row, View>(desk: Desk, rows: readonly Row[], view: (row: Row) => View) => {
  const { items, pageInfo } = paginate(desk.empty ? [] : rows, desk.request);
  return { items: items.map(view), pageInfo };
};

/** Writes down who did what. Nothing in this API changes or removes an entry. */
export function note(
  desk: Desk,
  entry: Pick<PlatformAuditEntry, 'action' | 'resource' | 'resourceId' | 'resourceName'> & {
    tenantId?: string | null;
    changes?: PlatformChange[];
    reason?: string;
  },
) {
  const { tenantId = null, changes = [], reason = '', ...facts } = entry;
  desk.data.audit.unshift({
    id: newId(desk.data, 'pau'),
    at: clock.now,
    operatorId: desk.me,
    ...facts,
    tenantId,
    changes,
    reason: reason.trim(),
  });
}

/** What is different, field by field, written the same way for every record. */
export const differences = <T extends object>(before: T, after: T): PlatformChange[] =>
  (Object.keys(after) as (keyof T & string)[]).flatMap((field) => {
    const [from, to] = [plain(before[field]), plain(after[field])];
    return from === to ? [] : [{ field, before: from, after: to }];
  });

function plain(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(plain).join(', ');
  if (typeof value === 'object') return Object.values(value).map(plain).join(', ');
  return String(value as string | number | boolean);
}
