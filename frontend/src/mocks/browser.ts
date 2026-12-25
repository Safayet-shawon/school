import { getResponse } from 'msw';
import { handlers } from './handlers';

/** Runs the mock handlers in the page and stops waiting when the request is cancelled. */
export async function answer(request: Request): Promise<Response> {
  const { signal } = request;
  signal.throwIfAborted();
  const cancelled = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  const response = await Promise.race([getResponse(handlers, request), cancelled]);
  if (!response) throw new Error(`No mock handler for ${request.method} ${request.url}`);
  return response;
}
