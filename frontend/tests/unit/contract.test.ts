// @vitest-environment node
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { demoAccounts, demoPassword } from '@/mocks/fixtures/accounts';
import { institutions } from '@/mocks/fixtures/institutions';
import { mockServer } from '@/mocks/node';
import { resetStores } from '@/mocks/store';

const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8'));
const ajv = new Ajv2020({ strict: false, formats: { date: true, 'date-time': true } });
ajv.addSchema(contract, 'contract');

const base = 'http://localhost/api/v1';
const pointer = (path: string) => path.replaceAll('/', '~1');

function expectToMatch(body: unknown, path: string, method: string, status: number) {
  const validate = ajv.compile({
    $ref: `contract#/paths/${pointer(path)}/${method}/responses/${status}/content/application~1json/schema`,
  });
  validate(body);
  expect(validate.errors ?? []).toEqual([]);
}

function expectProblem(body: unknown) {
  const validate = ajv.compile({ $ref: 'contract#/components/schemas/Problem' });
  validate(body);
  expect(validate.errors ?? []).toEqual([]);
}

const call = (path: string, account?: string, init: RequestInit = {}, tenant = 'rajarbag') =>
  fetch(base + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      cookie: `zs_demo_tenant=${tenant}${account ? `; zs_demo_account=${account}` : ''}`,
    },
  });
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

beforeAll(() => mockServer.listen({ onUnhandledFrame: 'error' }));
beforeEach(resetStores);
afterAll(() => mockServer.close());

describe('mock responses follow the OpenAPI contract', () => {
  it.each([
    ['/institution', '/institution'],
    ['/session', '/session'],
    ['/dashboard/summary', '/dashboard/summary'],
    ['/dashboard/school-day', '/dashboard/school-day'],
    ['/dashboard/attendance?shift=morning', '/dashboard/attendance'],
    ['/activity', '/activity'],
    ['/approvals?status=pending&page=1&pageSize=4', '/approvals'],
    ['/notices?page=1&pageSize=3', '/notices'],
    ['/notifications', '/notifications'],
  ])('GET %s', async (url, path) => {
    const response = await call(url, 'usr_admin');
    expect(response.status).toBe(200);
    expectToMatch(await response.json(), path, 'get', 200);
  });

  it('POST /auth/login', async () => {
    const response = await call(
      '/auth/login',
      undefined,
      post({ institutionalId: 'adm-1001', password: demoPassword }),
    );
    expectToMatch(await response.json(), '/auth/login', 'post', 200);
  });

  it('POST /notices', async () => {
    const draft = {
      title: 'A',
      body: 'B',
      audience: 'staff',
      publishOn: '2026-11-18',
      important: true,
    };
    const response = await call('/notices', 'usr_admin', post(draft));
    expect(response.status).toBe(201);
    expectToMatch(await response.json(), '/notices', 'post', 201);
  });

  it('has an institution and account set that match their schemas', () => {
    for (const institution of institutions) expectToMatch(institution, '/institution', 'get', 200);
    for (const account of demoAccounts) expectToMatch(account, '/session', 'get', 200);
  });
});

describe('mock rules', () => {
  it('asks for a sign-in when there is no session', async () => {
    const response = await call('/dashboard/summary');
    expect(response.status).toBe(401);
    expectProblem(await response.json());
  });

  it('refuses a role without the permission', async () => {
    const response = await call('/approvals', 'usr_student');
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'forbidden' });
  });

  it('locks an ID after five wrong passwords', async () => {
    const attempt = () =>
      call('/auth/login', undefined, post({ institutionalId: 'LOCK-1', password: 'wrong' }));
    for (let index = 0; index < 5; index += 1) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(423);
  });

  it('needs a reason to decline and refuses to decide twice', async () => {
    const decide = (body: unknown) => call('/approvals/apr_001/decision', 'usr_admin', post(body));
    expect((await decide({ decision: 'declined' })).status).toBe(422);
    expect((await decide({ decision: 'approved' })).status).toBe(200);
    expect((await decide({ decision: 'approved' })).status).toBe(409);
  });

  it('keeps each institution’s records apart', async () => {
    await call('/approvals/apr_001/decision', 'usr_admin', post({ decision: 'approved' }));
    const total = async (tenant: string) =>
      (await (await call('/approvals?status=pending', 'usr_admin', {}, tenant)).json()).pageInfo
        .total;
    expect(await total('rajarbag')).toBe(8);
    expect(await total('shapla')).toBe(9);
  });

  it('reports the same attendance on the summary and the chart', async () => {
    const summary = await (await call('/dashboard/summary', 'usr_admin')).json();
    const report = await (await call('/dashboard/attendance', 'usr_admin')).json();
    const byClass = report.classes.reduce(
      (sum: number, row: { present: number }) => sum + row.present,
      0,
    );
    expect(summary.attendance.present).toBe(byClass);
    expect(report.days.at(-1).present).toBe(byClass);
  });
});
