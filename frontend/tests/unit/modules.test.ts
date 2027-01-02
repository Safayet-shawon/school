// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Institution, Session, WorkspaceId } from '@/api/types';
import { changeDataset, changePlatform, readDataset } from '@/mocks/data/store';
import { institutions } from '@/mocks/fixtures/institutions';
import { can } from '@/platform/access/permissions';
import { navItemsFor } from '@/platform/navigation/nav-items';
import { workspaceBySlug } from '@/platform/navigation/workspaces';
import { call, put, read, setUpMockApi, testBrowser, type Caller } from './mock-api';

/** A module that Zerosoft26 or the school switched off is closed for the API, not only the menu. */
setUpMockApi();

const head = { account: 'usr_platform' };
const admin = { account: 'usr_farhana' };
const tahmid = { account: 'usr_tahmid' };
const shirin = { account: 'usr_shirin' };
const everything = institutions[0]!.enabledWorkspaces;
const child = 'std_rajarbag_tahmid';

async function without(...off: WorkspaceId[]) {
  const { tenant } = await read('/platform/tenants/inst_rajarbag', head);
  const body = {
    version: tenant.version,
    submissionKey: `modules-${off.join('-') || 'all'}`,
    modules: everything.filter((id) => !off.includes(id)),
    reason: 'Agreed with the school',
  };
  const answer = await put('/platform/tenants/inst_rajarbag/entitlements', body, head);
  expect(answer.status).toBe(200);
}

const status = async (path: string, caller: Caller) => (await call(path, caller)).status;
const session = (caller: Caller): Promise<Session> => read('/session', caller);

describe('a module that is not part of the plan', () => {
  it.each<[WorkspaceId, string, Caller]>([
    ['finance', '/finance/overview', { account: 'usr_jahangir' }],
    ['finance', '/finance/invoices', admin],
    ['finance', '/me/fees', tahmid],
    ['finance', `/me/children/${child}/fees`, shirin],
    ['inventory', '/inventory/items', { account: 'usr_selina' }],
    ['inventory', '/store/catalog', { account: 'usr_selina' }],
    ['inventory', '/procurement/orders', admin],
    // Accounts read these with a right of their own module.
    ['inventory', '/procurement/invoices', { account: 'usr_jahangir' }],
    ['hr', '/hr/employees', { account: 'usr_anis' }],
    ['hr', '/payroll/runs', admin],
    ['hr', '/me/staff', { account: 'usr_nasrin' }],
    ['campus', '/assets/records', admin],
    ['campus', '/assets/mine', { account: 'usr_nasrin' }],
    ['examinations', '/examinations/overview', { account: 'usr_rafiq' }],
    ['examinations', '/me/results', tahmid],
    ['examinations', `/me/students/${child}/examinations`, shirin],
    ['leadership', '/leadership/overview', admin],
    ['guardian', '/me/children', shirin],
    ['guardian', `/me/students/${child}/homework`, shirin],
    ['student', '/me/student', tahmid],
  ])('without %s, %s is refused and opens again with it', async (module, path, caller) => {
    expect(await status(path, caller)).toBe(200);
    await without(module);
    const refused = await call(path, caller);
    // Somebody else's child and a closed portal look the same from outside.
    expect([403, 404]).toContain(refused.status);
    await without();
    expect(await status(path, caller)).toBe(200);
  });

  it('takes the rights out of the session, so menus and pages follow', async () => {
    const before = await session(admin);
    await without('finance', 'hr');
    const after = await session(admin);
    expect(can(before, 'finance.view') && can(before, 'payroll.approve')).toBe(true);
    expect(can(after, 'finance.view') || can(after, 'payroll.approve')).toBe(false);
    expect(after.accessVersion).not.toBe(before.accessVersion);
    expect(after.membership!.assignments).toEqual(before.membership!.assignments);
    for (const permission of ['students.view', 'settings.manage', 'assets.view', 'exams.view']) {
      expect(can(after, permission as never)).toBe(true);
    }
  });

  it('leaves the rest of the school, and what other modules do, as it was', async () => {
    await without('finance', 'inventory', 'hr', 'examinations');
    for (const [path, caller] of [
      ['/students', admin],
      ['/attendance/sessions?from=2026-11-17&to=2026-11-17', admin],
      ['/leadership/overview', admin],
      ['/assets/records', admin],
      ['/assets/sources', admin],
      ['/assets/mine', { account: 'usr_nasrin' }],
      ['/me/teaching-day', { account: 'usr_nasrin' }],
      ['/me/children', shirin],
      [`/me/students/${child}/homework`, shirin],
      ['/notices', tahmid],
      ['/institution/settings', admin],
    ] as const) {
      expect(await status(path, caller), path).toBe(200);
    }
  });

  it('leaves results out of the report about a student', async () => {
    const path = `/me/students/${child}/report?period=month&on=2026-11-10`;
    expect((await read(path, tahmid)).results.length).toBeGreaterThan(0);
    await without('examinations');
    const report = await read(path, tahmid);
    expect(report.results).toEqual([]);
    expect(report.homework.due).toBeGreaterThan(0);
  });

  it('shows leadership only the areas that are left', async () => {
    await without('finance');
    const { metrics } = await read('/leadership/overview', admin);
    expect(metrics.length).toBeGreaterThan(0);
    expect(metrics.some((item: { domain: string }) => item.domain === 'finance')).toBe(false);
    expect(await status('/leadership/reports/finance', admin)).toBe(403);
  });

  it('keeps the records, and refuses a change without saving anything', async () => {
    await without('finance');
    const before = JSON.stringify(readDataset(testBrowser, 'rajarbag'));
    const body = { submissionKey: 'closed-module-1' };
    const answer = await call('/finance/journals', admin, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    expect(answer.status).toBe(403);
    expect(JSON.stringify(readDataset(testBrowser, 'rajarbag'))).toBe(before);
  });
});

it('a module the school itself switched off is closed as well', async () => {
  const caller = { account: 'usr_selina' };
  expect(await status('/inventory/items', caller)).toBe(200);
  changeDataset(testBrowser, 'rajarbag', (data) => {
    data.settings.enabledWorkspaces = everything.filter((id) => id !== 'inventory');
  });
  expect(await status('/inventory/items', caller)).toBe(403);
});

it('a role whose workspace is closed gives nothing, whatever the right', async () => {
  // At this school the principal has no second role that would give the same right.
  const principal = { account: 'usr_shapla_mahbub', tenant: 'shapla' };
  expect(await status('/students', principal)).toBe(200);
  changePlatform(testBrowser, (data) => {
    const tenant = data.tenants.find(({ slug }) => slug === 'shapla')!;
    tenant.modules = tenant.modules.filter((id) => id !== 'leadership');
  });
  expect(await status('/students', principal)).toBe(403);
  expect((await session(principal)).membership!.assignments).toHaveLength(1);
});

it('the menu leaves out pages that no right of their module guards', async () => {
  const closed = (...off: WorkspaceId[]): Pick<Institution, 'enabledWorkspaces'> => ({
    enabledWorkspaces: everything.filter((id) => !off.includes(id)),
  });
  const keys = async (caller: Caller, slug: string, institution = closed()) =>
    navItemsFor(workspaceBySlug(slug)!, await session(caller), institution).map(({ key }) => key);
  expect(await keys(tahmid, 'student')).toEqual(
    expect.arrayContaining(['own_fees', 'own_results', 'own_exam_schedule']),
  );
  const student = await keys(tahmid, 'student', closed('finance', 'examinations'));
  expect(student).not.toContain('own_fees');
  expect(student).not.toContain('own_results');
  expect(student).toContain('own_homework');
  const jahangir = { account: 'usr_jahangir' };
  expect(await keys(jahangir, 'finance')).toContain('finance_payables');
  const accounts = await keys(jahangir, 'finance', closed('inventory', 'hr'));
  expect(accounts).not.toContain('finance_payables');
  expect(accounts).not.toContain('my_payslips');
  expect(accounts).toContain('my_assets');
});
