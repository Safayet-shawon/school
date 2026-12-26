import 'server-only';
import { headers } from 'next/headers';
import {
  buildPath,
  type Operation,
  type Options,
  type PathsWith,
  type SuccessBody,
} from './operations';
import { ApiProblem, readProblem } from './problem';

async function send(path: string): Promise<Response> {
  const incoming = await headers();
  const cookie = incoming.get('cookie') ?? '';
  if (process.env.NEXT_PUBLIC_API_MODE === 'mock') {
    const { answer } = await import('@/mocks/server');
    return answer(new Request(`http://demo.localhost/api/v1${path}`, { headers: { cookie } }));
  }
  const origin = process.env.API_ORIGIN;
  if (!origin) throw new Error('API_ORIGIN is required when NEXT_PUBLIC_API_MODE is "live".');
  return fetch(`${origin}/api/v1${path}`, {
    headers: { cookie, 'x-forwarded-host': incoming.get('host') ?? '' },
    cache: 'no-store',
  });
}

/**
 * Reads the API while a page is rendered. The host and cookies are forwarded so
 * the backend resolves the institution and the person itself.
 */
export async function serverGet<P extends PathsWith<'get'>>(
  path: P,
  { query, path: params }: Pick<Options<Operation<P, 'get'>>, 'query' | 'path'> = {},
): Promise<SuccessBody<Operation<P, 'get'>>> {
  const response = await send(buildPath(path, params as object, query as object));
  if (!response.ok) throw new ApiProblem(await readProblem(response));
  return (await response.json()) as SuccessBody<Operation<P, 'get'>>;
}
