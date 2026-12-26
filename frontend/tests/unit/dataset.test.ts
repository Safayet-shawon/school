// @vitest-environment node
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDataset } from '@/mocks/data/seed';
import { fileStorage } from '@/mocks/data/storage';
import { changeDataset, readDataset, resetDatasets, setStorage } from '@/mocks/data/store';
import { accountsAt } from '@/mocks/fixtures/accounts';
import { institutions } from '@/mocks/fixtures/institutions';
import { call, read, send, setUpMockApi } from './mock-api';

setUpMockApi();

const browser = 'a'.repeat(32);
const other = 'b'.repeat(32);
const admin = { account: 'usr_farhana', browser };
const approve = (caller = admin) =>
  send('/approvals/apr_001/decision', { decision: 'approved' }, caller);
const pending = async (caller: object) =>
  (await read('/approvals?status=pending', caller)).pageInfo.total;

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'demo-data-'));
  setStorage(fileStorage(root));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('saved demo data', () => {
  it('survives a restart and another person signing in', async () => {
    await approve();
    // A new storage object knows only what is on the disk, as a restarted server does.
    setStorage(fileStorage(root));
    expect(await pending(admin)).toBe(8);
    expect(await pending({ account: 'usr_mahbub', browser })).toBe(8);
  });

  it('is separate for each school and each browser', async () => {
    await approve();
    expect(await pending({ ...admin, tenant: 'shapla' })).toBe(9);
    expect(await pending({ ...admin, browser: other })).toBe(9);
    expect(readdirSync(root)).toEqual([browser]);
    expect(readdirSync(join(root, browser))).toEqual(['rajarbag.json']);
  });

  it('goes back to the start for every school when reset, for this browser only', async () => {
    await approve();
    await approve({ ...admin, tenant: 'shapla' } as typeof admin);
    await approve({ ...admin, browser: other });
    resetDatasets(browser);
    expect(await pending(admin)).toBe(9);
    expect(await pending({ ...admin, tenant: 'shapla' })).toBe(9);
    expect(await pending({ ...admin, browser: other })).toBe(8);
  });

  it('writes nothing until something changes', async () => {
    await call('/dashboard/summary', admin);
    expect(readdirSync(root)).toEqual([]);
  });

  it('starts again from an old format or a damaged file', () => {
    changeDataset(browser, 'rajarbag', (data) => void (data.version = 0));
    expect(readDataset(browser, 'rajarbag')).toEqual(createDataset('rajarbag'));
    writeFileSync(join(root, browser, 'rajarbag.json'), '{"version":');
    expect(readDataset(browser, 'rajarbag')).toEqual(createDataset('rajarbag'));
  });

  it('never uses a cookie as a path', async () => {
    await approve({ ...admin, browser: '../../outside' });
    expect(readdirSync(root)).toEqual(['shared']);
  });

  it('stores no password', async () => {
    await send('/auth/login', { institutionalId: 'ADM-1001', password: 'my-secret' }, { browser });
    expect(readFileSync(join(root, browser, 'rajarbag.json'), 'utf8')).not.toContain('my-secret');
  });

  it('removes a cover teacher from the list and keeps the lesson covered', async () => {
    const day = await read('/dashboard/school-day', admin);
    const [lesson] = day.uncovered;
    const [teacher] = day.availableTeachers;
    await send('/cover-assignments', { lessonId: lesson.id, teacherId: teacher.id }, admin);
    const after = await read('/dashboard/school-day', admin);
    expect(after.lessonsRunning).toBe(day.lessonsRunning + 1);
    expect(after.availableTeachers.map((item: { id: string }) => item.id)).not.toContain(
      teacher.id,
    );
  });
});

describe.each(institutions.map((item) => item.slug))('records at %s', (slug) => {
  const data = createDataset(slug);

  it('point only at people and notices that exist', () => {
    const people = [
      ...data.approvals.map((item) => item.requestedById),
      ...data.notices.map((item) => item.authorId),
      ...data.activity.map((item) => item.actorId),
      ...data.lessons.map((item) => item.teacherId),
      ...data.freeTeachers.map((item) => item.teacherId),
      ...Object.keys(data.reads),
    ];
    for (const id of people) expect(data.people).toHaveProperty(id);
    const notices = data.notices.map((item) => item.id);
    for (const { to } of data.notifications) {
      if ('noticeId' in to) expect(notices).toContain(to.noticeId);
    }
  });

  it('use the same names as the accounts', () => {
    for (const { user, membership } of accountsAt(slug)) {
      if (membership) expect(data.people[user.id]).toEqual(user);
    }
  });

  it('never use one ID twice', () => {
    for (const list of [data.approvals, data.notices, data.activity, data.notifications]) {
      expect(new Set(list.map((item) => item.id)).size).toBe(list.length);
    }
  });
});
