import { http, HttpResponse, type DefaultBodyType } from 'msw';
import type { Permission } from '@/api/types';
import type { Refusal } from '../data/discipline';
import type { Dataset } from '../data/types';
import { missing, open, stale, url, type Context } from '../http';
import { bodyAs, type Check } from '../rules/shape';
import { bodyForPrint, printOf, sentBefore } from '../sent-requests';
import { refused } from './exam-commands';

interface Work<Body, Row> {
  context: Context;
  data: Dataset;
  body: Body;
  row: Row;
  params: Record<string, string>;
}

interface Setup {
  path: string;
  method?: 'post' | 'put';
  /** What the office needs. A family needs a link instead, which `allowed` and `find` check. */
  permission: Permission | null;
  allowed?: (context: Context) => Response | null;
  shape: Record<string, Check>;
}

interface Change<Body, Row> extends Setup {
  /** Only what this person may see. Anything else is answered as if it did not exist. */
  find: (data: Dataset, context: Context, params: Record<string, string>) => Row | undefined;
  refusal?: (work: Work<Body, Row>) => Refusal | Response | null | undefined;
  versionOf?: (row: Row) => number;
  run: (work: Work<Body, Row>) => Response | void;
  view: (work: Work<Body, Row>) => DefaultBodyType;
}

/** Permission, then the words of the request. Nothing is read or saved before both are fine. */
async function prepared<Body>(
  info: { request: Request; cookies: Record<string, string>; params: object },
  { permission, allowed, shape }: Setup,
) {
  const context = await open(info, permission);
  if (context instanceof Response) return context;
  const no = allowed?.(context);
  if (no) return no;
  const print = printOf(info.request, await bodyForPrint(info.request));
  const body = await bodyAs<Body>(info.request, shape);
  if (body instanceof Response) return body;
  return { context, body, print, params: info.params as Record<string, string> };
}

const keyOf = (body: object) => ('submissionKey' in body ? String(body.submissionKey) : null);

/**
 * One change of one financial record. The order never varies: may this person see it, was the
 * same request sent before, is it possible now, did somebody else change it, and only then the
 * change. A repeated request does nothing again, and shows the record only to somebody who may
 * still see it. When any step refuses, nothing at all is saved.
 */
export function change<Body extends object, Row>(setup: Change<Body, Row>) {
  const { path, find, refusal, versionOf, run, view } = setup;
  return http[setup.method ?? 'post'](url(path), async (info) => {
    const ready = await prepared<Body>(info, setup);
    if (ready instanceof Response) return ready;
    const { context, body, print, params } = ready;
    const key = keyOf(body);
    return context.change((data) => {
      const row = find(data, context, params);
      if (row === undefined) return missing();
      const work = { context, data, body, row, params };
      if (key) {
        const before = sentBefore(data.financeRequests, context.session, key, print);
        if (before instanceof Response) return before;
        if (before) return HttpResponse.json(view(work));
      }
      const no = refusal?.(work);
      if (no) return no instanceof Response ? no : refused(no);
      if (versionOf && 'version' in body && body.version !== versionOf(row)) return stale();
      const wrong = run(work);
      if (wrong) return wrong;
      if (key) {
        const byId = context.session.user.id;
        data.financeRequests.push({ key, byId, print, recordId: path });
      }
      return HttpResponse.json(view(work));
    });
  });
}

interface Creation<Body, Row> extends Setup {
  create: (work: Omit<Work<Body, Row>, 'row'>) => (Row & { id: string }) | Response;
  /** Answers a repeated request, so it asks again whether this person may see the record. */
  find: (
    data: Dataset,
    context: Context,
    id: string,
    params: Record<string, string>,
  ) => Row | undefined;
  view: (work: Omit<Work<Body, Row>, 'body' | 'params'>) => DefaultBodyType;
}

/** Adds one record. The same request twice is one record, one receipt and one ledger entry. */
export function creation<Body extends object, Row>(setup: Creation<Body, Row>) {
  const { path, create, find, view } = setup;
  return http.post(url(path), async (info) => {
    const ready = await prepared<Body>(info, setup);
    if (ready instanceof Response) return ready;
    const { context, body, print, params } = ready;
    const key = keyOf(body);
    return context.change((data) => {
      const answer = (row: Row) => HttpResponse.json(view({ context, data, row }), { status: 201 });
      if (key) {
        const before = sentBefore(data.financeRequests, context.session, key, print);
        if (before instanceof Response) return before;
        if (before) {
          const known = find(data, context, before, params);
          return known === undefined ? missing() : answer(known);
        }
      }
      const row = create({ context, data, body, params });
      if (row instanceof Response) return row;
      if (key) {
        const byId = context.session.user.id;
        data.financeRequests.push({ key, byId, print, recordId: row.id });
      }
      return answer(row);
    });
  });
}

/** One read for people with the permission. */
export const reading = (
  path: string,
  permission: Permission | null,
  answer: (
    context: Context,
    request: Request,
    params: Record<string, string>,
  ) => DefaultBodyType | Response,
) =>
  http.get(url(path), async (info) => {
    const context = await open(info, permission);
    if (context instanceof Response) return context;
    const result = answer(context, info.request, info.params as Record<string, string>);
    return result instanceof Response ? result : HttpResponse.json(result);
  });

export const doing = (context: Context, at: string) => ({
  at,
  byId: context.session.user.id,
});
