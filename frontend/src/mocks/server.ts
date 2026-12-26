import { getResponse } from 'msw';
import { handlers } from './handlers';

/**
 * Answers a request on the server with the fictional API. The route handler uses
 * it for the browser and server components use it directly.
 */
export async function answer(request: Request): Promise<Response> {
  const response = await getResponse(handlers, request);
  return (
    response ??
    Response.json({ status: 404, code: 'not_found', title: 'No such endpoint' }, { status: 404 })
  );
}
