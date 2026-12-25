import { env } from '@/config/env';
import { ApiProblem } from './problem';
import type { paths } from './schema.gen';
import { transport } from './transport';
import type { Problem } from './types';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

type Operation<P extends keyof paths, M extends Method> = M extends keyof paths[P]
  ? NonNullable<paths[P][M]>
  : never;

type JsonOf<T> = T extends { content: { 'application/json': infer Body } } ? Body : undefined;

type SuccessBody<Op> = Op extends { responses: infer R }
  ? { [Status in keyof R & (200 | 201 | 202 | 204)]: JsonOf<R[Status]> }[keyof R &
      (200 | 201 | 202 | 204)]
  : never;

type QueryOf<Op> = Op extends { parameters: { query?: infer Q } } ? Q : never;
type PathOf<Op> = Op extends { parameters: { path: infer P } } ? P : never;
type BodyOf<Op> = Op extends { requestBody: { content: { 'application/json': infer B } } }
  ? B
  : never;

type PathsWith<M extends Method> = {
  [P in keyof paths]: paths[P] extends Record<M, object> ? P : never;
}[keyof paths];

interface Options<Op> {
  query?: QueryOf<Op>;
  path?: PathOf<Op>;
  body?: BodyOf<Op>;
  signal?: AbortSignal;
}

const TIMEOUT_MS = 20_000;

function buildUrl(path: string, params?: object, query?: object) {
  const filled = path.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = (params as Record<string, unknown> | undefined)?.[key];
    if (value === undefined) throw new Error(`Missing path parameter "${key}" for ${path}`);
    return encodeURIComponent(String(value));
  });
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) search.set(key, String(value));
  }
  const suffix = search.size > 0 ? `?${search}` : '';
  return `${env.apiBaseUrl}${filled}${suffix}`;
}

async function readProblem(response: Response): Promise<Problem> {
  try {
    return (await response.json()) as Problem;
  } catch {
    return { status: response.status, code: 'server_error', title: response.statusText };
  }
}

async function send<Op>(method: Method, path: string, options: Options<Op> = {}) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  try {
    const url = buildUrl(path, options.path as object, options.query as object);
    const request = new Request(new URL(url, window.location.origin), {
      method: method.toUpperCase(),
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    });
    response = await transport(request);
  } catch (cause) {
    if (options.signal?.aborted) throw cause;
    throw new ApiProblem({ status: 0, code: 'network_error', title: 'Could not reach the server' });
  }
  if (!response.ok) throw new ApiProblem(await readProblem(response));
  if (response.status === 204) return undefined;
  return (await response.json()) as unknown;
}

export const api = {
  get: <P extends PathsWith<'get'>>(path: P, options?: Options<Operation<P, 'get'>>) =>
    send('get', path, options) as Promise<SuccessBody<Operation<P, 'get'>>>,
  post: <P extends PathsWith<'post'>>(path: P, options?: Options<Operation<P, 'post'>>) =>
    send('post', path, options) as Promise<SuccessBody<Operation<P, 'post'>>>,
};
