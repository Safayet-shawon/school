// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { memoryStorage, type Storage as DemoStorage } from '@/mocks/data/storage';
import { setStorage } from '@/mocks/data/store';
import { answer, mostBodyBytes } from '@/mocks/server';
import { expectProblem } from './contract-check';

/** Everything here goes through the door of the fictional API, as the browser's requests do. */
const owner = 'c'.repeat(32);
const cookieOf = (account: string, more = `; zs_demo_data=${owner}`) =>
  `zs_demo_tenant=rajarbag; zs_demo_account=${account}${more}`;

let writes: string[];
beforeEach(() => {
  const storage = memoryStorage();
  writes = [];
  const watched: DemoStorage = {
    ...storage,
    write(...args: Parameters<DemoStorage['write']>) {
      writes.push(args[0]);
      return storage.write(...args);
    },
  };
  setStorage(watched);
});

const ask = (path: string, cookie: string, init: RequestInit = {}) =>
  answer(
    new Request(`http://localhost/api/v1${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', cookie },
    }),
  );

interface Operation {
  requestBody?: unknown;
  parameters?: { $ref?: string; name?: string }[];
}
const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8')) as {
  paths: Record<string, Record<string, Operation>>;
};
const withBody = Object.entries(contract.paths).flatMap(([path, methods]) =>
  ['post', 'put'].flatMap((method) => (methods[method]?.requestBody ? [{ path, method }] : [])),
);
// Between them they hold every right, so that the body is really read.
const accounts = ['usr_farhana', 'usr_jahangir', 'usr_nasrin', 'usr_shirin'];

describe('a body that is not what the contract asks for', () => {
  const bodies = {
    'broken JSON': '{"a":',
    nothing: '',
    null: 'null',
    'a list': '[]',
    words: '"text"',
    'a number': '7',
  };
  it('covers every operation that takes one', () => {
    expect(withBody.length).toBeGreaterThan(280);
  });

  it.each(Object.entries(bodies))(
    'is refused without a change or a crash: %s',
    async (_, body) => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const wrong: string[] = [];
      for (const [index, { path, method }] of withBody.entries()) {
        const account = accounts[index % accounts.length]!;
        for (const who of account === accounts[0] ? [account] : [accounts[0]!, account]) {
          const response = await ask(path.replace(/\{\w+\}/g, 'x'), cookieOf(who), {
            method: method.toUpperCase(),
            body,
          });
          if (response.status < 400 || response.status >= 500) {
            wrong.push(`${method} ${path}: ${response.status}`);
          } else expectProblem(await response.json());
        }
      }
      expect(wrong).toEqual([]);
      expect(writes).toEqual([]);
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    },
    60_000,
  );

  it('is refused when it is larger than any real request, whatever its header says', async () => {
    const body = JSON.stringify({ title: 'x'.repeat(mostBodyBytes) });
    const response = await ask('/notices', cookieOf('usr_farhana'), { method: 'POST', body });
    expect(response.status).toBe(413);
    expectProblem(await response.json());
    expect(writes).toEqual([]);
  });
});

describe('a cookie that cannot be read', () => {
  it.each(['%', '%E0%A4%A', '%ZZ'])('counts as not there: %s', async (value) => {
    expect((await ask('/institution', `other=${value}`)).status).toBe(200);
    const broken = await ask('/session', `zs_demo_tenant=rajarbag; zs_demo_account=${value}`);
    expect(broken.status).toBe(401);
    expectProblem(await broken.json());
    // The others next to it still work.
    expect((await ask('/session', `${cookieOf('usr_farhana')}; other=${value}`)).status).toBe(200);
  });

  it('is one person for every reader when it comes twice', async () => {
    const response = await ask(
      '/session',
      `${cookieOf('usr_farhana')}; zs_demo_account=usr_kamrul`,
    );
    const session = (await response.json()) as { user: { id: string }; accessVersion: string };
    expect(session.user.id).toBe('usr_kamrul');
    expect(response.headers.get('X-Access-Version')).toBe(session.accessVersion);
  });
});

describe('a browser without an ID of its own', () => {
  const decide = { method: 'POST', body: '{"decision":"approved"}' };
  const pending = async (cookie: string) => {
    const response = await ask('/approvals?status=pending', cookie);
    return ((await response.json()) as { pageInfo: { total: number } }).pageInfo.total;
  };
  const without = {
    missing: '',
    empty: '; zs_demo_data=',
    short: '; zs_demo_data=abc',
    'a path': '; zs_demo_data=..%2F..%2Foutside',
    'the old shared name': '; zs_demo_data=shared',
    'not decodable': '; zs_demo_data=%E0%A4%A',
    'in capitals': `; zs_demo_data=${'C'.repeat(32)}`,
  };

  it.each(Object.entries(without))('changes nothing and gets one: %s', async (_, data) => {
    const cookie = cookieOf('usr_farhana', data);
    expect(await pending(cookie)).toBe(9);
    const refused = await ask('/approvals/apr_001/decision', cookie, decide);
    expect(refused.status).toBe(409);
    const problem = (await refused.json()) as { code: string };
    expectProblem(problem);
    expect(problem.code).toBe('context_changed');
    expect(writes).toEqual([]);

    const given =
      /^zs_demo_data=([a-f0-9]{32}); Path=\/; Max-Age=\d+; HttpOnly; SameSite=Lax$/.exec(
        refused.headers.get('Set-Cookie') ?? '',
      );
    expect(given).not.toBeNull();
    // With it, the same request works, and only that browser sees the change.
    const mine = cookieOf('usr_farhana', `; zs_demo_data=${given![1]}`);
    expect((await ask('/approvals/apr_001/decision', mine, decide)).status).toBe(200);
    expect(await pending(mine)).toBe(8);
    expect(await pending(cookie)).toBe(9);
    expect(await pending(cookieOf('usr_farhana'))).toBe(9);
  });

  it('is never given the same ID as another, and one with an ID keeps it', async () => {
    const [one, two] = await Promise.all(
      [1, 2].map(async () => (await ask('/institution', '')).headers.get('Set-Cookie')),
    );
    expect(one).not.toBe(two);
    expect((await ask('/institution', cookieOf('usr_farhana'))).headers.has('Set-Cookie')).toBe(
      false,
    );
  });
});

describe('an answer of the API', () => {
  it('is never kept by a cache', async () => {
    for (const path of ['/session', '/members', '/nowhere']) {
      const response = await ask(path, cookieOf('usr_farhana'));
      expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    }
  });

  it('tells nothing about a failure inside', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    setStorage({
      ...memoryStorage(),
      read: () => {
        throw new Error('C:/secret/place is full');
      },
    });
    const response = await ask('/institution', `zs_demo_data=${owner}`).catch(() => null);
    expect(response?.status).toBe(500);
    const text = await response!.text();
    expectProblem(JSON.parse(text));
    expect(text).not.toContain('secret');
    errors.mockRestore();
  });
});

describe('the number of a page', () => {
  const lists = Object.entries(contract.paths).flatMap(([path, { get }]) =>
    !path.includes('{') &&
    get?.parameters?.some((item) => /page$/i.test(item.$ref ?? item.name ?? ''))
      ? [path]
      : [],
  );
  const ranges = 'from=2026-11-01&to=2026-11-17&month=2026-10';

  it('is found in the contract', () => expect(lists.length).toBeGreaterThan(40));

  it.each(['-1', '0', '1.5', 'NaN', 'Infinity', '1e3', '9999999', '', 'abc', '0x10', ' 1'])(
    'is refused by every list: "%s"',
    async (value) => {
      const wrong: string[] = [];
      for (const path of lists) {
        for (const key of ['page', 'pageSize']) {
          const query = `${ranges}&${key}=${encodeURIComponent(value)}`;
          for (const who of accounts) {
            const response = await ask(`${path}?${query}`, cookieOf(who));
            if ([401, 403, 404].includes(response.status)) continue;
            const { fields } = (await response.json()) as { fields?: Record<string, string> };
            if (response.status !== 422 || !fields) wrong.push(`${path} ${key} ${response.status}`);
            break;
          }
        }
      }
      expect(wrong).toEqual([]);
    },
    60_000,
  );

  it('has its usual meaning otherwise', async () => {
    const info = async (query: string) => {
      const response = await ask(`/members${query}`, cookieOf('usr_farhana'));
      const body = (await response.json()) as { pageInfo: object; items: unknown[] };
      return { ...body.pageInfo, shown: body.items.length };
    };
    expect(await info('')).toMatchObject({ page: 1, pageSize: 20, shown: 20 });
    expect(await info('?page=2&pageSize=7')).toMatchObject({ page: 2, pageSize: 7, shown: 7 });
    expect(await info('?pageSize=5000')).toMatchObject({ pageSize: 100, shown: 100 });
    expect(await info('?page=999999')).toMatchObject({ page: 999999, shown: 0 });
  });
});

describe('a question with nonsense in it', () => {
  const components = (
    contract as unknown as {
      components: { parameters: Record<string, { name: string; in: string }> };
    }
  ).components.parameters;
  const reads = Object.entries(contract.paths).flatMap(([path, { get }]) => {
    const names = (get?.parameters ?? [])
      .map((item) => (item.$ref ? components[item.$ref.split('/').at(-1)!]! : item))
      .filter((item) => (item as { in?: string }).in === 'query')
      .map((item) => item.name!);
    return names.length > 0 ? [{ path, names }] : [];
  });
  const longest = { from: '0001-01-01', to: '9999-12-31', month: '9999-12', date: '9999-12-31' };

  it.each([
    ['words', () => 'x'],
    ['nothing', () => ''],
    ['a formula of a database', () => "' OR 1=1 --"],
    ['the name of a built-in', () => '__proto__'],
    ['the longest time there is', (name: string) => longest[name as 'from'] ?? '1'],
    ['a very long value', () => 'ক'.repeat(2000)],
  ] as [string, (name: string) => string][])(
    'never ends in a crash or a long wait: %s',
    async (_, valueOf) => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const wrong: string[] = [];
      for (const { path, names } of reads) {
        const query = new URLSearchParams(names.map((name) => [name, valueOf(name)]));
        query.delete('page');
        query.delete('pageSize');
        for (const who of accounts) {
          const started = performance.now();
          const response = await ask(
            `${path.replace(/\{\w+\}/g, 'x')}?${query.toString()}`,
            cookieOf(who),
          );
          const took = performance.now() - started;
          if (response.status >= 500) wrong.push(`${path}: ${response.status}`);
          if (took > 5000) wrong.push(`${path}: ${Math.round(took)} ms`);
          if (![401, 403].includes(response.status)) break;
        }
      }
      expect(wrong).toEqual([]);
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    },
    60_000,
  );
});
