// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { memoryStorage } from '@/mocks/data/storage';
import { setStorage } from '@/mocks/data/store';
import { answer } from '@/mocks/server';
import { expectProblem } from './contract-check';
import { sampleOf, variantsOf } from './request-shapes';

/** Each rule the contract has for a request of the heads is broken once, in a body that is right otherwise. */
const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8')) as {
  paths: Record<string, Record<string, { requestBody?: unknown }>>;
};
const requests = Object.entries(contract.paths).flatMap(([path, methods]) =>
  /^\/(communications|leadership)\//.test(path) || path === '/me/communication-preferences'
    ? ['post', 'put'].flatMap((method) =>
        methods[method]?.requestBody ? [[method, path] as const] : [],
      )
    : [],
);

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

const ask = (method: string, path: string, body: unknown) =>
  answer(
    new Request(`http://localhost/api/v1${path.replace(/\{\w+\}/g, 'x')}`, {
      method: method.toUpperCase(),
      headers: {
        'Content-Type': 'application/json',
        cookie: `zs_demo_tenant=rajarbag; zs_demo_account=usr_farhana; zs_demo_data=${'e'.repeat(32)}`,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );

describe('a request about notices and figures', () => {
  it('is one of those the contract has', () => expect(requests.length).toBe(7));

  it.each(requests)(
    'names what is wrong and changes nothing: %s %s',
    async (method, path) => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const good = sampleOf(path, method) as Record<string, unknown>;
      const wrong: string[] = [];
      for (const { name, body, at } of variantsOf(path, method, good).broken) {
        const response = await ask(method, path, body);
        if (response.status !== 422) {
          wrong.push(`${name} -> ${response.status}`);
          continue;
        }
        const problem = (await response.json()) as { fields?: Record<string, string> };
        expectProblem(problem);
        const named = Object.keys(problem.fields ?? {});
        if (!named.some((key) => at.startsWith(key) || key.startsWith(at))) {
          wrong.push(`${name} -> names ${named.join()}`);
        }
      }
      expect(wrong).toEqual([]);
      expect(write).not.toHaveBeenCalled();
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    },
    40_000,
  );

  it.each(requests)('refuses a body that is not JSON: %s %s', async (method, path) => {
    for (const body of ['{"version":', 'null', '[]', '"text"', '']) {
      const { status } = await ask(method, path, body);
      expect([400, 422]).toContain(status);
    }
    expect(write).not.toHaveBeenCalled();
  });
});
