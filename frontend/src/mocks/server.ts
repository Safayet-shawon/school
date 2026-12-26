import { getResponse } from 'msw';
import { handlers } from './handlers';
import { sessionOf } from './http';

const cookiesOf = (request: Request) =>
  Object.fromEntries(
    (request.headers.get('cookie') ?? '').split('; ').flatMap((entry) => {
      const at = entry.indexOf('=');
      return at < 1 ? [] : [[entry.slice(0, at), decodeURIComponent(entry.slice(at + 1))]];
    }),
  );

/**
 * Answers a request on the server with the fictional API. The route handler uses
 * it for the browser and server components use it directly.
 */
export async function answer(request: Request): Promise<Response> {
  const cookies = cookiesOf(request);
  const response = await getResponse(handlers, request);
  if (!response) {
    return Response.json(
      { status: 404, code: 'not_found', title: 'No such endpoint' },
      { status: 404 },
    );
  }
  // Resolved after the answer, so a change that affects this person is already in it.
  const session = sessionOf(cookies);
  const headers = new Headers(response.headers);
  if (session) headers.set('X-Access-Version', session.accessVersion);
  return new Response(response.body, { status: response.status, headers });
}
