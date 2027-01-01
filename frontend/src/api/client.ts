import { env } from '@/config/env';
import { startChange } from './keepalive';
import {
  buildPath,
  type Operation,
  type Options,
  type PathsWith,
  type SuccessBody,
} from './operations';
import { ApiProblem, readProblem } from './problem';
import { expectedContext, noticeAccess } from './request-context';

const TIMEOUT_MS = 20_000;

async function send<Op>(method: string, path: string, options: Options<Op> = {}) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const context = expectedContext();
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  const change = method === 'GET' ? null : startChange(body);
  let response: Response;
  try {
    const url = env.apiBaseUrl + buildPath(path, options.path as object, options.query as object);
    response = await fetch(url, {
      method,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(context ? { 'X-Expected-Context': context } : {}),
      },
      body,
      keepalive: change?.keepalive ?? false,
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
  } catch (cause) {
    if (options.signal?.aborted) throw cause;
    throw new ApiProblem({ status: 0, code: 'network_error', title: 'Could not reach the server' });
  } finally {
    change?.done();
  }
  noticeAccess(context, response.headers.get('X-Access-Version'));
  if (!response.ok) throw new ApiProblem(await readProblem(response));
  if (response.status === 204) return undefined;
  try {
    return (await response.json()) as unknown;
  } catch (cause) {
    if (options.signal?.aborted) throw cause;
    throw new ApiProblem({
      status: 502,
      code: 'server_error',
      title: 'The answer was not readable',
    });
  }
}

const unanswered = new Map<string, Promise<unknown>>();

/**
 * A button shows that it is busy a moment after the first click. A double click is quicker, so an
 * equal change that is still unanswered is not sent a second time: both get the same answer. Once
 * it was answered or has failed, the same change may be sent again.
 */
function change<Op>(method: string, path: string, options: Options<Op> = {}) {
  // Whoever can give a request up needs one of their own.
  if (options.signal) return send(method, path, options);
  const key = JSON.stringify([expectedContext(), method, path, options]);
  const same = unanswered.get(key);
  if (same) return same;
  const answer = send(method, path, options).finally(() => unanswered.delete(key));
  unanswered.set(key, answer);
  return answer;
}

/** For the browser. Server components read through server-client.ts. */
export const api = {
  get: <P extends PathsWith<'get'>>(path: P, options?: Options<Operation<P, 'get'>>) =>
    send('GET', path, options) as Promise<SuccessBody<Operation<P, 'get'>>>,
  post: <P extends PathsWith<'post'>>(path: P, options?: Options<Operation<P, 'post'>>) =>
    change('POST', path, options) as Promise<SuccessBody<Operation<P, 'post'>>>,
  put: <P extends PathsWith<'put'>>(path: P, options?: Options<Operation<P, 'put'>>) =>
    change('PUT', path, options) as Promise<SuccessBody<Operation<P, 'put'>>>,
  delete: <P extends PathsWith<'delete'>>(path: P, options?: Options<Operation<P, 'delete'>>) =>
    change('DELETE', path, options) as Promise<SuccessBody<Operation<P, 'delete'>>>,
};
