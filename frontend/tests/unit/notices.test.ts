// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AppNotification, Notice, NoticeDraft } from '@/api/types';
import { clock } from '@/mocks/clock';
import { call, read, send, setUpMockApi, type Caller } from './mock-api';

setUpMockApi();

const admin = { account: 'usr_farhana' };
const principal = { account: 'usr_mahbub' };
const teacher = { account: 'usr_nasrin' };
const student = { account: 'usr_tahmid' };
const guardian = { account: 'usr_shirin' };
const platform = { account: 'usr_platform' };

const received = async (caller: Caller): Promise<Notice[]> =>
  (await read('/notices?pageSize=50', caller)).items;
const audiences = async (caller: Caller) =>
  [...new Set((await received(caller)).map((notice) => notice.audience))].sort();
const inbox = (caller: Caller): Promise<AppNotification[]> => read('/notifications', caller);
const unread = async (caller: Caller) =>
  (await inbox(caller)).filter((item) => !item.read).map((item) => item.id);

const draft: NoticeDraft = {
  title: 'Sports day',
  body: 'It starts at nine.',
  audience: 'students',
  publishOn: '2026-11-17',
  important: false,
};
const publish = async (change: Partial<NoticeDraft> = {}, caller: Caller = admin) =>
  (await (await send('/notices', { ...draft, ...change }, caller)).json()) as Notice;
const sees = async (caller: Caller, { id }: Notice) =>
  (await received(caller)).some((notice) => notice.id === id);
const isTold = async (caller: Caller) =>
  (await inbox(caller)).some((item) => item.title.en.includes(draft.title));

describe('who receives a notice', () => {
  it('gives each group its own notices and the ones for everyone', async () => {
    expect(await audiences(student)).toEqual(['everyone', 'students']);
    expect(await audiences(guardian)).toEqual(['everyone', 'guardians']);
    expect(await audiences(teacher)).toEqual(['everyone', 'staff']);
  });

  it.each([
    ['students', student, [guardian, teacher]],
    ['guardians', guardian, [student, teacher]],
    ['staff', teacher, [student, guardian]],
  ] as const)('sends a new notice for %s to nobody else', async (audience, reader, others) => {
    const notice = await publish({ audience });
    expect(await sees(reader, notice)).toBe(true);
    expect(await isTold(reader)).toBe(true);
    for (const other of others) {
      expect(await sees(other, notice)).toBe(false);
      expect(await isTold(other)).toBe(false);
    }
  });

  it('counts only what the reader may see', async () => {
    const page = await read('/notices?pageSize=1', student);
    expect(page.pageInfo.total).toBe((await received(student)).length);
  });

  it('keeps notices away from people who are not members', async () => {
    expect((await call('/notices', platform)).status).toBe(403);
    expect((await call('/notifications', platform)).status).toBe(403);
    expect((await call('/notices', { ...student, tenant: 'shapla' })).status).toBe(403);
  });
});

describe('a notice with a later date', () => {
  const later = { publishOn: '2026-11-20', audience: 'everyone' } as const;

  it('stays hidden from every reader until its date', async () => {
    const notice = await publish(later);
    expect(notice.state).toBe('scheduled');
    for (const reader of [student, guardian, teacher, admin]) {
      expect(await sees(reader, notice)).toBe(false);
      expect(await isTold(reader)).toBe(false);
    }
    clock.now = '2026-11-19T23:59:00+06:00';
    expect(await sees(student, notice)).toBe(false);

    clock.now = '2026-11-20T00:00:00+06:00';
    expect(await sees(student, notice)).toBe(true);
    expect(await isTold(student)).toBe(true);
  });

  it('is listed for people who publish, and for nobody else', async () => {
    const { id } = await publish(later);
    const { items } = await read('/notices?view=managed&pageSize=50', principal);
    expect(items.find((notice: Notice) => notice.id === id)).toMatchObject({ state: 'scheduled' });
    for (const reader of [student, guardian, teacher]) {
      expect((await call('/notices?view=managed', reader)).status).toBe(403);
    }
  });
});

describe('publishing', () => {
  it('is refused without the permission', async () => {
    for (const caller of [student, guardian, teacher]) {
      expect((await send('/notices', draft, caller)).status).toBe(403);
    }
  });

  it.each([
    [{ publishOn: '2026-11-16' }, 'publishOn'],
    [{ publishOn: 'soon' }, 'publishOn'],
    [{ title: '  ' }, 'title'],
    [{ body: '' }, 'body'],
    [{ audience: 'nobody' as NoticeDraft['audience'] }, 'audience'],
  ])('refuses %o', async (change, field) => {
    const response = await send('/notices', { ...draft, ...change }, admin);
    expect(response.status).toBe(422);
    expect(Object.keys((await response.json()).fields)).toEqual([field]);
  });

  it('does not notify the author about their own notice', async () => {
    await publish({ audience: 'everyone' });
    expect(await isTold(admin)).toBe(false);
    expect(await isTold(principal)).toBe(true);
  });
});

describe('read notifications', () => {
  it('belong to one person', async () => {
    const mine = await unread(admin);
    const theirs = await unread(principal);
    expect(mine.length).toBeGreaterThan(0);
    expect((await send('/notifications/read', { ids: mine }, admin)).status).toBe(204);
    expect(await unread(admin)).toEqual([]);
    expect(await unread(principal)).toEqual(theirs);
  });

  it('are kept apart at each school the person works at', async () => {
    const shapla = { ...admin, tenant: 'shapla' };
    const before = await unread(shapla);
    await send('/notifications/read', { ids: await unread(admin) }, admin);
    expect(await unread(shapla)).toEqual(before);
  });

  it('cannot be changed for something the person never received', async () => {
    const [own] = await inbox(student);
    const others = (await inbox(admin)).find((item) => item.kind === 'approval')!;
    for (const ids of [[others.id], [own!.id, others.id], ['ntf_unknown']]) {
      const response = await send('/notifications/read', { ids }, student);
      expect(response.status).toBe(404);
    }
    // Nothing was changed on the way to refusing, not even the person's own.
    expect(await unread(student)).toContain(own!.id);
    expect(await unread(admin)).toContain(others.id);
  });

  it('cannot reveal a scheduled notice', async () => {
    await publish({ publishOn: '2026-11-20' });
    clock.now = '2026-11-20T09:00:00+06:00';
    const told = (await inbox(student)).find((item) => item.title.en.includes(draft.title))!;
    clock.now = '2026-11-17T10:42:00+06:00';
    expect((await send('/notifications/read', { ids: [told.id] }, student)).status).toBe(404);
  });

  it('needs a list of IDs', async () => {
    for (const body of [{}, { ids: [] }, { ids: 'ntf_1' }]) {
      expect((await send('/notifications/read', body, admin)).status).toBe(422);
    }
  });
});
