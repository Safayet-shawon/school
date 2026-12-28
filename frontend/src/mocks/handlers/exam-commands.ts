import { http, HttpResponse, type DefaultBodyType } from 'msw';
import type { Permission, Session } from '@/api/types';
import type { Refusal } from '../data/discipline';
import type { Dataset } from '../data/types';
import { missing, open, outOfScope, problem, stale, url } from '../http';
import { bodyAs, type Check } from '../rules/shape';
import { bodyForPrint, printOf, sentBefore } from '../sent-requests';

export const refused = (refusal: Refusal) =>
  'scope' in refusal
    ? outOfScope()
    : problem(
        409,
        refusal.locked ? 'record_locked' : 'conflict',
        'Not possible in the present state of this record',
        refusal.fields,
      );
export const conflict = (field: string, code: string) => refused({ fields: { [field]: code } });

export interface Work<Body, Row> {
  request: Request;
  data: Dataset;
  session: Session;
  row: Row;
  body: Body;
  params: Record<string, string>;
}

interface Setup<Body, Row> {
  method?: 'post' | 'put';
  path: string;
  permission: Permission;
  shape: Record<string, Check>;
  /** Only what this person may see. Anything else is answered as if it did not exist. */
  find: (data: Dataset, session: Session, params: Record<string, string>) => Row | undefined;
  refusal?: (work: Work<Body, Row>) => Refusal | Response | null | undefined;
  /** Where the version of the record is kept, when the request names one. */
  versionOf?: (row: Row, work: Work<Body, Row>) => number;
  run: (work: Work<Body, Row>) => Response | void;
  view: (work: Work<Body, Row>) => DefaultBodyType | Response;
}

/**
 * One change of one record. The order never varies: may this person see it, was it sent before,
 * may they do this, is it possible now, did somebody else change it, and only then the change.
 * When any of it fails, nothing at all is saved.
 */
export function command<Body extends object, Row>(setup: Setup<Body, Row>) {
  const { path, permission, shape, find, refusal, versionOf, run, view } = setup;
  return http[setup.method ?? 'post'](url(path), async (info) => {
    const context = await open(info, permission, { everywhere: false });
    if (context instanceof Response) return context;
    const print = printOf(info.request, await bodyForPrint(info.request));
    const body = await bodyAs<Body>(info.request, shape);
    if (body instanceof Response) return body;
    const { session } = context;
    const params = info.params as Record<string, string>;
    const key = 'submissionKey' in body ? String(body.submissionKey) : null;
    return context.change((data) => {
      const row = find(data, session, params);
      if (row === undefined) return missing();
      const work = { request: info.request, data, session, row, body, params };
      const answer = () => {
        const result = view(work);
        return result instanceof Response ? result : HttpResponse.json(result);
      };
      if (key) {
        const before = sentBefore(data.examRequests, session, key, print);
        if (before instanceof Response) return before;
        if (before) return answer();
      }
      const no = refusal?.(work);
      if (no) return no instanceof Response ? no : refused(no);
      if (versionOf && 'version' in body && body.version !== versionOf(row, work)) return stale();
      const wrong = run(work);
      if (wrong) return wrong;
      if (key) {
        data.examRequests.push({ key, byId: session.user.id, print, recordId: path });
      }
      return answer();
    });
  });
}

interface Creation<Body, Row> {
  path: string;
  permission: Permission;
  shape: Record<string, Check>;
  create: (work: Omit<Work<Body, Row>, 'row' | 'request'>) => (Row & { id: string }) | Response;
  /** Only what this person may see now. It answers a repeated request, so it guards that too. */
  find: (data: Dataset, session: Session, id: string) => Row | undefined;
  view: (work: Pick<Work<Body, Row>, 'data' | 'session' | 'row'>) => DefaultBodyType;
}

/**
 * Adds one record. Sent twice, it is still one record. A repeated request shows it as a normal
 * read would: whoever may no longer see the record gets 404, as if it did not exist.
 */
export function creation<Body extends { submissionKey: string }, Row>(setup: Creation<Body, Row>) {
  const { path, permission, shape, create, find, view } = setup;
  return http.post(url(path), async (info) => {
    const context = await open(info, permission, { everywhere: false });
    if (context instanceof Response) return context;
    const print = printOf(info.request, await bodyForPrint(info.request));
    const body = await bodyAs<Body>(info.request, shape);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const before = sentBefore(data.examRequests, session, body.submissionKey, print);
      if (before instanceof Response) return before;
      if (before) {
        const known = find(data, session, before);
        return known === undefined
          ? missing()
          : HttpResponse.json(view({ data, session, row: known }), { status: 201 });
      }
      const params = info.params as Record<string, string>;
      const row = create({ data, session, body, params });
      if (row instanceof Response) return row;
      data.examRequests.push({
        key: body.submissionKey,
        byId: session.user.id,
        print,
        recordId: row.id,
      });
      return HttpResponse.json(view({ data, session, row }), { status: 201 });
    });
  });
}
