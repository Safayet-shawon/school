// @vitest-environment node
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { accountsAt, demoPassword, suspendedAt } from '@/mocks/fixtures/accounts';
import { institutions } from '@/mocks/fixtures/institutions';
import { call, read, send, setUpMockApi } from './mock-api';

const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8'));
const ajv = new Ajv2020({ strict: false, formats: { date: true, 'date-time': true } });
ajv.addSchema(contract, 'contract');

const admin = { account: 'usr_farhana' };
const pointer = (path: string) => path.replaceAll('/', '~1');

const compiled = new Map<string, ReturnType<typeof ajv.compile>>();

/** Compiling takes far longer than checking, so each schema is compiled once. */
function validatorOf($ref: string) {
  const validate = compiled.get($ref) ?? ajv.compile({ $ref });
  compiled.set($ref, validate);
  return validate;
}

function expectToMatch(body: unknown, path: string, method: string, status: number) {
  const validate = validatorOf(
    `contract#/paths/${pointer(path)}/${method}/responses/${status}/content/application~1json/schema`,
  );
  validate(body);
  expect(validate.errors ?? []).toEqual([]);
}

function expectProblem(body: unknown) {
  const validate = validatorOf('contract#/components/schemas/Problem');
  validate(body);
  expect(validate.errors ?? []).toEqual([]);
}

setUpMockApi();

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
    ['/institution/settings', '/institution/settings'],
    ['/campuses', '/campuses'],
    ['/academics/years', '/academics/years'],
    ['/academics/sessions', '/academics/sessions'],
    ['/academics/terms', '/academics/terms'],
    ['/academics/shifts', '/academics/shifts'],
    ['/academics/classes', '/academics/classes'],
    ['/academics/groups', '/academics/groups'],
    ['/academics/sections', '/academics/sections'],
    ['/academics/subjects', '/academics/subjects'],
    ['/academics/subject-mappings', '/academics/subject-mappings'],
    ['/academics/rooms', '/academics/rooms'],
    ['/calendar/events', '/calendar/events'],
    ['/academics/reference', '/academics/reference'],
    ['/academics/readiness', '/academics/readiness'],
    ['/policies', '/policies'],
    ['/members', '/members'],
    ['/members/linkable', '/members/linkable'],
    ['/access/roles', '/access/roles'],
    ['/access/assignments', '/access/assignments'],
    ['/imports', '/imports'],
    ['/audit', '/audit'],
    ['/members/mbr_rajarbag_delwar', '/members/{memberId}'],
  ])('GET %s', async (url, path) => {
    const response = await call(url, admin);
    expect(response.status).toBe(200);
    expectToMatch(await response.json(), path, 'get', 200);
  });

  it('POST /auth/login', async () => {
    const response = await send('/auth/login', {
      institutionalId: 'adm-1001',
      password: demoPassword,
    });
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
    const response = await send('/notices', draft, admin);
    expect(response.status).toBe(201);
    expectToMatch(await response.json(), '/notices', 'post', 201);
  });

  it('has an institution and account set that match their schemas', () => {
    for (const institution of institutions) expectToMatch(institution, '/institution', 'get', 200);
    for (const { slug } of institutions) {
      for (const account of [...accountsAt(slug), ...suspendedAt(slug)]) {
        expectToMatch(account, '/session', 'get', 200);
      }
    }
  });
});

describe('mock rules', () => {
  it('asks for a sign-in when there is no session', async () => {
    const response = await call('/dashboard/summary');
    expect(response.status).toBe(401);
    expectProblem(await response.json());
  });

  it('refuses a role without the permission', async () => {
    const response = await call('/approvals', { account: 'usr_tahmid' });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'forbidden' });
  });

  it('locks an ID after five wrong passwords', async () => {
    const attempt = () => send('/auth/login', { institutionalId: 'LOCK-1', password: 'wrong' });
    for (let index = 0; index < 5; index += 1) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(423);
  });

  it('needs a reason to decline and refuses to decide twice', async () => {
    const decide = (body: unknown) => send('/approvals/apr_001/decision', body, admin);
    expect((await decide({ decision: 'declined' })).status).toBe(422);
    expect((await decide({ decision: 'approved' })).status).toBe(200);
    expect((await decide({ decision: 'approved' })).status).toBe(409);
  });

  it('reports the same attendance on the summary and the chart', async () => {
    const summary = await read('/dashboard/summary', admin);
    const report = await read('/dashboard/attendance', admin);
    const byClass = report.classes.reduce(
      (sum: number, row: { present: number }) => sum + row.present,
      0,
    );
    expect(summary.attendance.present).toBe(byClass);
    expect(report.days.at(-1).present).toBe(byClass);
  });
});
