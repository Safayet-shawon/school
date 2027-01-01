// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import type { Policy } from '@/api/types';
import { memoryStorage } from '@/mocks/data/storage';
import { setStorage } from '@/mocks/data/store';
import { answer } from '@/mocks/server';
import { expectProblem } from './contract-check';
import { sampleOf, variantsOf } from './request-shapes';

/**
 * The requests of the modules that came first. Each rule of their contract is broken once, in a
 * body that is right otherwise. The newer modules have tests of this kind of their own.
 */
const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8')) as {
  paths: Record<string, Record<string, { requestBody?: unknown }>>;
};
const older =
  /^\/(auth|approvals|notices|notifications|campuses|academics|calendar|institution|policies|members|access|imports|admissions|enrollment-rules|students|guardian-links|promotions|public)(\/|$)/;
const requests = Object.entries(contract.paths).flatMap(([path, methods]) =>
  older.test(path)
    ? ['post', 'put'].flatMap((method) =>
        methods[method]?.requestBody ? [[method, path] as const] : [],
      )
    : [],
);
/** Each policy is saved by itself, with its fields named from there. */
const parts = ['attendance', 'grading', 'discipline', 'approvals', 'corrections'];
const policies = '/policies/{policyKind}';
const cases = requests.flatMap<readonly [string, string, string]>(([method, path]) =>
  path === policies
    ? parts.map((part) => [method, path, part] as const)
    : [[method, path, ''] as const],
);
/**
 * These tell the state of the record, or that there is none, before what is wrong in the form.
 * With an invented record they answer 404, and that is right as well.
 */
const recordFirst = [
  'put /students/{studentId}',
  'post /students/{studentId}/achievements',
  'post /admissions/applications/{applicationId}/enrollment',
  'post /public/admissions/progress',
  'post /access/preview',
  'post /access/assignments',
];
const always = /(left out|null|wrong kind|an object|a fraction)$/;

const write = vi.fn();
beforeEach(() => {
  write.mockClear();
  const storage = memoryStorage();
  setStorage({
    ...storage,
    write: (...args) => {
      write();
      storage.write(...args);
    },
  });
});

const ask = (method: string, path: string, body?: unknown) =>
  answer(
    new Request(`http://localhost/api/v1${path}`, {
      method: method.toUpperCase(),
      headers: {
        'Content-Type': 'application/json',
        cookie: `zs_demo_tenant=rajarbag; zs_demo_account=usr_farhana; zs_demo_data=${'d'.repeat(32)}`,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );

describe('a request of the first modules', () => {
  it('is one of those the contract has', () => expect(requests.length).toBeGreaterThan(75));

  it.each(cases)(
    'names what is wrong and changes nothing: %s %s %s',
    async (method, path, part) => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const good = sampleOf(path, method) as Record<string, unknown>;
      if (part) {
        for (const other of parts) if (other !== part) delete good[other];
        const policies = (await (await ask('get', '/policies')).json()) as Policy[];
        // Otherwise the older revision would be what is wrong.
        good.expectedRevision = policies.find((item) => item.kind === part)!.revisions[0]!.revision;
      }
      const address = path.replace('{policyKind}', part).replace(/\{\w+\}/g, 'x');
      const wrong: string[] = [];
      const late = recordFirst.includes(`${method} ${path}`);
      for (const { name, body, at } of variantsOf(path, method, good).broken) {
        // A policy that was left out of the sample has nothing to break.
        if (part && parts.includes(at.split('.')[0]!) && !at.startsWith(part)) continue;
        const response = await ask(method, address, body);
        const { status } = response;
        if (late && status === 404) continue;
        if (status < 400 || status >= 500 || (always.test(name) && status !== 422)) {
          wrong.push(`${name} -> ${status}`);
          continue;
        }
        const problem = (await response.json()) as { fields?: Record<string, string> };
        expectProblem(problem);
        const named = Object.keys(problem.fields ?? {});
        const places = [at, at.replace(`${part}.`, '')];
        const isNamed = named.some((key) =>
          places.some((place) => place.startsWith(key) || key.startsWith(place)),
        );
        if (always.test(name) && !isNamed) wrong.push(`${name} -> names ${named.join()}`);
      }
      expect(wrong).toEqual([]);
      expect(write).not.toHaveBeenCalled();
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    },
    40_000,
  );

  it.each([
    ['put', '/students/{studentId}'],
    ['post', '/students/{studentId}/achievements'],
  ])('names it for a record that exists as well: %s %s', async (method, path) => {
    const list = (await (await ask('get', '/students')).json()) as {
      items: { id: string; version: number }[];
    };
    const { id } = list.items[0]!;
    const { version } = (await (await ask('get', `/students/${id}`)).json()) as {
      version: number;
    };
    const good = {
      ...(sampleOf(path, method) as object),
      ...(method === 'put' ? { version } : {}),
    };
    const wrong: string[] = [];
    for (const { name, body, at } of variantsOf(path, method, good).broken) {
      if (!always.test(name) || at === 'version') continue;
      const { status } = await ask(method, path.replace('{studentId}', id), body);
      if (status !== 422) wrong.push(`${name} -> ${status}`);
    }
    expect(wrong).toEqual([]);
    expect(write).not.toHaveBeenCalled();
  });
});
