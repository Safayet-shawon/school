import { env } from '@/config/env';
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
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      // A change in progress is finished even if the person leaves or reloads the page.
      keepalive: method !== 'GET',
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
  } catch (cause) {
    if (options.signal?.aborted) throw cause;
    throw new ApiProblem({ status: 0, code: 'network_error', title: 'Could not reach the server' });
  }
  noticeAccess(context, response.headers.get('X-Access-Version'));
  if (!response.ok) throw new ApiProblem(await readProblem(response));
  if (response.status === 204) return undefined;
  return (await response.json()) as unknown;
}

/** For the browser. Server components read through server-client.ts. */
export const api = {
  get: <P extends PathsWith<'get'>>(path: P, options?: Options<Operation<P, 'get'>>) =>
    send('GET', path, options) as Promise<SuccessBody<Operation<P, 'get'>>>,
  post: <P extends PathsWith<'post'>>(path: P, options?: Options<Operation<P, 'post'>>) =>
    send('POST', path, options) as Promise<SuccessBody<Operation<P, 'post'>>>,
  put: <P extends PathsWith<'put'>>(path: P, options?: Options<Operation<P, 'put'>>) =>
    send('PUT', path, options) as Promise<SuccessBody<Operation<P, 'put'>>>,
  delete: <P extends PathsWith<'delete'>>(path: P, options?: Options<Operation<P, 'delete'>>) =>
    send('DELETE', path, options) as Promise<SuccessBody<Operation<P, 'delete'>>>,
};
