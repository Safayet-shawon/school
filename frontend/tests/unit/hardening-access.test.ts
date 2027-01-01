// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { memoryStorage } from '@/mocks/data/storage';
import { setStorage } from '@/mocks/data/store';
import { answer } from '@/mocks/server';
import { expectProblem } from './contract-check';
import { sampleOf } from './request-shapes';

/**
 * The same questions for every operation of the contract at once: does it need an account, does it
 * keep families out of the work of the staff, and does it ever show one school to another?
 */
interface Operation {
  requestBody?: unknown;
  security?: unknown[];
}
const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8')) as {
  paths: Record<string, Record<string, Operation>>;
};
const operations = Object.entries(contract.paths).flatMap(([path, methods]) =>
  ['get', 'post', 'put', 'delete'].flatMap((method) => {
    const operation = methods[method];
    if (!operation) return [];
    return [{ method, path, open: operation.security?.length === 0, ...operation }];
  }),
);
const owner = 'e'.repeat(32);
let writes: string[] = [];

const ask = (
  method: string,
  path: string,
  account: string | null,
  tenant: string,
  body?: unknown,
) =>
  answer(
    new Request(`http://localhost/api/v1${path}`, {
      method: method.toUpperCase(),
      headers: {
        'Content-Type': 'application/json',
        cookie: [
          `zs_demo_tenant=${tenant}`,
          `zs_demo_data=${owner}`,
          ...(account ? [`zs_demo_account=${account}`] : []),
        ].join('; '),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );

const staff = ['usr_farhana', 'usr_jahangir', 'usr_anis', 'usr_selina', 'usr_nasrin', 'usr_mahbub'];
const families = ['usr_tahmid', 'usr_shirin'];
const range = 'from=2026-11-01&to=2026-11-17&month=2026-10&date=2026-11-17&pageSize=100';

/** Real IDs of this school for the parameters of a path, found the way a person finds them. */
const known = new Map<string, string[]>();
const parameterOf = (path: string) => [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => name!);
const keyOf = (path: string, name: string) => path.slice(0, path.indexOf(`{${name}}`));

/** Every address of a path with real IDs, a few of each, or with an invented one. */
function addresses(path: string): string[] {
  const [name] = parameterOf(path);
  if (!name) return [path];
  const ids = known.get(keyOf(path, name)) ?? known.get(name) ?? ['x'];
  return ids.slice(0, 2).flatMap((id) => addresses(path.replace(`{${name}}`, id)));
}

beforeAll(async () => {
  const storage = memoryStorage();
  setStorage({
    ...storage,
    write(...args) {
      writes.push(args[1]);
      storage.write(...args);
    },
  });
  for (const { method, path } of operations) {
    if (method !== 'get' || path.includes('{')) continue;
    for (const account of [...staff, ...families]) {
      const response = await ask('get', `${path}?${range}`, account, 'rajarbag');
      if (!response.ok) continue;
      const body = (await response.json()) as { items?: { id?: unknown }[] } | { id?: unknown }[];
      const rows = Array.isArray(body) ? body : (body?.items ?? []);
      const ids = rows.flatMap((row) => (typeof row?.id === 'string' ? [row.id] : []));
      if (ids.length === 0) continue;
      known.set(`${path}/`, ids);
      break;
    }
  }
  // The names other paths use for the same records.
  const names = {
    studentId: '/students/',
    examId: '/examinations/exams/',
    employeeId: '/hr/employees/',
    runId: '/payroll/runs/',
    sectionId: '/academics/sections/',
  };
  for (const [name, list] of Object.entries(names)) known.set(name, known.get(list) ?? []);
  writes = [];
}, 110_000);

describe('every operation of the contract', () => {
  it('can be tried with real records', () => {
    expect(operations.length).toBeGreaterThan(450);
    expect([...known.values()].filter((ids) => ids.length > 0).length).toBeGreaterThan(40);
    for (const name of ['studentId', 'examId', 'employeeId', 'runId', 'sectionId']) {
      expect(known.get(name), name).not.toHaveLength(0);
    }
  });

  it('needs an account, unless the contract opens it to everybody', async () => {
    const wrong: string[] = [];
    for (const { method, path, open, requestBody } of operations) {
      if (open || path === '/auth/logout') continue;
      const body = requestBody ? sampleOf(path, method) : undefined;
      const response = await ask(method, addresses(path)[0]!, null, 'rajarbag', body);
      if (response.status !== 401) wrong.push(`${method} ${path}: ${response.status}`);
      else expectProblem(await response.json());
    }
    expect(wrong).toEqual([]);
    expect(writes).toEqual([]);
  }, 110_000);

  it.each(families)(
    'of the staff stays closed to a family: %s',
    async (account) => {
      const wrong: string[] = [];
      for (const { method, path, open, requestBody } of operations) {
        if (open || /^\/(me|auth|session|notices|notifications|calendar)(\/|$)/.test(path))
          continue;
        const body = requestBody ? sampleOf(path, method) : undefined;
        for (const address of addresses(path)) {
          const response = await ask(method, `${address}?${range}`, account, 'rajarbag', body);
          if (![403, 404].includes(response.status)) {
            wrong.push(`${method} ${address}: ${response.status}`);
          }
        }
      }
      expect(wrong).toEqual([]);
      expect(writes).toEqual([]);
    },
    60_000,
  );

  it('never shows a record of one school to the administrator of another', async () => {
    const wrong: string[] = [];
    let compared = 0;
    for (const { method, path } of operations) {
      if (method !== 'get' || !path.includes('{')) continue;
      for (const address of addresses(path)) {
        const asked = `${address}?${range}`;
        let here: string | null = null;
        for (const account of staff) {
          const response = await ask('get', asked, account, 'rajarbag');
          if (response.ok) {
            here = await response.text();
            break;
          }
        }
        if (here === null) continue;
        compared += 1;
        for (const account of staff) {
          const there = await ask('get', asked, account, 'shapla');
          if (there.ok && (await there.text()) === here) wrong.push(`${account} ${address}`);
        }
      }
    }
    expect(compared).toBeGreaterThan(60);
    expect(wrong).toEqual([]);
  }, 110_000);
});
