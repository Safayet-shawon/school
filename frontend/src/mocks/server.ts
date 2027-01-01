import { getResponse } from 'msw';
import type { ProblemCode } from '@/api/types';
import {
  decodeCookie,
  demoCookies,
  isOwnerId,
  newOwnerId,
  ownerCookieSeconds,
} from '@/config/demo';
import { handlers } from './handlers';
import { sessionOf } from './http';

/** More than the largest import needs, and far less than would trouble the server. */
export const mostBodyBytes = 4 * 1024 * 1024;

const refusal = (status: number, code: ProblemCode, title: string) =>
  Response.json(
    { status, code, title },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );

/** A cookie that cannot be decoded is left out. If a name comes twice, the last one counts. */
const cookiesOf = (request: Request): Record<string, string> =>
  Object.fromEntries(
    (request.headers.get('cookie') ?? '').split(/;\s*/).flatMap((entry) => {
      const at = entry.indexOf('=');
      const value = at < 1 ? undefined : decodeCookie(entry.slice(at + 1));
      return value === undefined ? [] : [[entry.slice(0, at), value]];
    }),
  );

/** Reads no further than the limit, whatever the length in the header claims. */
async function bytesOf(request: Request): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get('content-length')) > mostBodyBytes) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > mostBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}

/** The same request with cookies every reader understands alike, and a body of a sane size. */
async function tidy(request: Request, cookies: Record<string, string>) {
  const headers = new Headers(request.headers);
  const cookie = Object.entries(cookies)
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join('; ');
  if (cookie) headers.set('cookie', cookie);
  else headers.delete('cookie');
  const { method, url } = request;
  if (method === 'GET' || method === 'HEAD') return new Request(url, { method, headers });
  const body = await bytesOf(request);
  return body && new Request(url, { method, headers, body: body.length > 0 ? body : null });
}

async function respond(request: Request, cookies: Record<string, string>): Promise<Response> {
  try {
    const sent = await tidy(request, cookies);
    if (!sent) return refusal(413, 'validation_failed', 'The request is too large');
    return (await getResponse(handlers, sent)) ?? refusal(404, 'not_found', 'No such endpoint');
  } catch (error) {
    // What went wrong is for the log of the server. The browser learns only that it did.
    console.error('The fictional API failed', error);
    return refusal(500, 'server_error', 'Something went wrong');
  }
}

/**
 * Answers a request on the server with the fictional API. The route handler uses
 * it for the browser and server components use it directly.
 */
export async function answer(request: Request): Promise<Response> {
  const cookies = cookiesOf(request);
  const response = await respond(request, cookies);
  const headers = new Headers(response.headers);
  // Names and marks of children must not stay in the cache of a shared computer.
  headers.set('Cache-Control', 'private, no-store');
  // Resolved after the answer, so a change that affects this person is already in it.
  const session = sessionOf(cookies);
  if (session) headers.set('X-Access-Version', session.accessVersion);
  // Pages give out the ID. This is for a browser that lost it while a page was open.
  if (!isOwnerId(cookies[demoCookies.data])) {
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
    headers.append(
      'Set-Cookie',
      `${demoCookies.data}=${newOwnerId()}; Path=/; Max-Age=${ownerCookieSeconds}; HttpOnly; SameSite=Lax${secure}`,
    );
  }
  return new Response(response.body, { status: response.status, headers });
}
