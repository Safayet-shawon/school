import { afterAll, beforeAll, beforeEach } from 'vitest';
import type { WorkspaceId } from '@/api/types';
import { clock } from '@/mocks/clock';
import { memoryStorage } from '@/mocks/data/storage';
import { changeDataset, changePlatform, setStorage } from '@/mocks/data/store';
import { demoNow } from '@/mocks/fixtures/school';
import { mockServer } from '@/mocks/node';

/** The browser of every call that names no other. Without one nothing could be saved. */
export const testBrowser = '0'.repeat(32);

export interface Caller {
  account?: string;
  tenant?: string;
  /** Names a browser, because each one has its own records. */
  browser?: string;
  headers?: Record<string, string>;
}

export function call(
  path: string,
  { account, tenant = 'rajarbag', browser = testBrowser, headers }: Caller = {},
  init: RequestInit = {},
) {
  const cookies = [
    `zs_demo_tenant=${tenant}`,
    account && `zs_demo_account=${account}`,
    browser && `zs_demo_data=${browser}`,
  ];
  return fetch(`http://localhost/api/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      cookie: cookies.filter(Boolean).join('; '),
      ...headers,
    },
  });
}

export const read = async (path: string, caller?: Caller) => (await call(path, caller)).json();

export const send = (path: string, body: unknown, caller?: Caller) =>
  call(path, caller, { method: 'POST', body: JSON.stringify(body) });

export const put = (path: string, body: unknown, caller?: Caller) =>
  call(path, caller, { method: 'PUT', body: JSON.stringify(body) });

export const remove = (path: string, caller?: Caller) => call(path, caller, { method: 'DELETE' });

/** Starts the fictional API for a file, with fresh records and the usual clock in every test. */
export function setUpMockApi() {
  beforeAll(() => mockServer.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    setStorage(memoryStorage());
    clock.now = demoNow;
  });
  afterAll(() => mockServer.close());
}

/**
 * Adds a module to the plan of a school. Without it every request is refused before anything else
 * is looked at, so a test about other rules, such as the records of another school, proves nothing.
 */
export function openModule(tenant: string, id: WorkspaceId) {
  changePlatform(testBrowser, (data) => {
    data.tenants.find(({ slug }) => slug === tenant)!.modules.push(id);
  });
  changeDataset(testBrowser, tenant, (data) => {
    data.settings.enabledWorkspaces.push(id);
  });
}
