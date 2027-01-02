// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

/** Runs public/sw.js with a pretend browser, and keeps count of everything it stores. */
function worker({ online = true } = {}) {
  const listeners: Record<string, (event: object) => void> = {};
  const stored: string[] = [];
  const deleted: string[] = [];
  const offline = { page: 'offline' };
  const network = { page: 'network' };
  const fetch = vi.fn(() => (online ? Promise.resolve(network) : Promise.reject(new Error())));
  const cache = { add: async (request: { url: string }) => void stored.push(request.url) };
  const caches = {
    open: async () => new Proxy(cache, { get: (of, key) => Reflect.get(of, key) }),
    keys: async () => ['zerosoft26-offline-1', 'something-older'],
    delete: async (name: string) => void deleted.push(name),
    match: async (path: string) => (path === '/offline.html' ? offline : undefined),
  };
  const self = {
    addEventListener: (name: string, run: (event: object) => void) => (listeners[name] = run),
    skipWaiting: async () => undefined,
    registration: {},
  };
  const Request = class {
    constructor(readonly url: string) {}
  };
  const source = readFileSync('public/sw.js', 'utf8');
  runInNewContext(source, { self, caches, fetch, Request, Response: { error: () => null } });
  const wait = async (name: string) => {
    let done: unknown;
    listeners[name]!({ waitUntil: (work: unknown) => (done = work) });
    await done;
  };
  const ask = (request: object) => {
    let answer: Promise<unknown> | undefined;
    const respondWith = (value: Promise<unknown>) => (answer = value);
    listeners.fetch!({ request, respondWith, preloadResponse: Promise.resolve(undefined) });
    return answer;
  };
  return { wait, ask, stored, deleted, offline, network };
}

it('stores the page without connection and nothing else', async () => {
  const { wait, ask, stored, deleted, network } = worker();
  await wait('install');
  await wait('activate');
  expect(await ask({ mode: 'navigate', method: 'GET', url: '/en/student/fees' })).toBe(network);
  expect(stored).toEqual(['/offline.html']);
  expect(deleted).toEqual(['something-older']);
});

it('does not touch records, files or changes', () => {
  const { ask } = worker();
  expect(ask({ mode: 'cors', method: 'GET', url: '/api/v1/students' })).toBeUndefined();
  expect(ask({ mode: 'cors', method: 'POST', url: '/api/v1/finance/payments' })).toBeUndefined();
  expect(ask({ mode: 'no-cors', method: 'GET', url: '/brand/emblem.png' })).toBeUndefined();
});

it('shows the page without connection when a page cannot be reached', async () => {
  const { ask, offline } = worker({ online: false });
  expect(await ask({ mode: 'navigate', method: 'GET', url: '/bn/guardian' })).toBe(offline);
});
