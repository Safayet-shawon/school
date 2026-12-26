import type { paths } from './schema.gen';

/** Types that follow from the contract, shared by the browser and the server client. */
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

export type Operation<P extends keyof paths, M extends Method> = M extends keyof paths[P]
  ? NonNullable<paths[P][M]>
  : never;

type JsonOf<T> = T extends { content: { 'application/json': infer Body } } ? Body : undefined;

export type SuccessBody<Op> = Op extends { responses: infer R }
  ? { [Status in keyof R & (200 | 201 | 202 | 204)]: JsonOf<R[Status]> }[keyof R &
      (200 | 201 | 202 | 204)]
  : never;

type QueryOf<Op> = Op extends { parameters: { query?: infer Q } } ? Q : never;
type PathOf<Op> = Op extends { parameters: { path: infer P } } ? P : never;
type BodyOf<Op> = Op extends { requestBody: { content: { 'application/json': infer B } } }
  ? B
  : never;

export type PathsWith<M extends Method> = {
  [P in keyof paths]: paths[P] extends Record<M, object> ? P : never;
}[keyof paths];

export interface Options<Op> {
  query?: QueryOf<Op>;
  path?: PathOf<Op>;
  body?: BodyOf<Op>;
  signal?: AbortSignal;
}

/** Fills in path parameters and adds the query string. */
export function buildPath(path: string, params?: object, query?: object) {
  const filled = path.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = (params as Record<string, unknown> | undefined)?.[key];
    if (value === undefined) throw new Error(`Missing path parameter "${key}" for ${path}`);
    return encodeURIComponent(String(value));
  });
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) search.set(key, String(value));
  }
  return search.size > 0 ? `${filled}?${search}` : filled;
}
