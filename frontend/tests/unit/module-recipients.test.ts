// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import type { AppNotification, Notice, Session, WorkspaceId } from '@/api/types';
import { clock } from '@/mocks/clock';
import { readersOf } from '@/mocks/data/ai/reports';
import type { AiReportDraftRow } from '@/mocks/data/ai/types';
import { changePlatform } from '@/mocks/data/store';
import { can } from '@/platform/access/permissions';
import { call, read, setUpMockApi, testBrowser, type Caller } from './mock-api';
import { change, data, get, post } from './phase-03';
import { ok } from './phase-06';
import {
  deliveries,
  draft,
  farhana,
  key,
  mahbub,
  moved,
  nasrin,
  noticeOf,
  shirin,
  step,
} from './phase-13';

/**
 * A closed module counts wherever somebody's rights are worked out from the records, not only for
 * the person who asks: for whoever delegated a right, and for everybody a message goes to.
 */
setUpMockApi();

const selina = { account: 'usr_selina' };
const status = async (path: string, caller: Caller) => (await call(path, caller)).status;
const session = (caller: Caller): Promise<Session> => read('/session', caller);
const reads = async (id: string, caller: Caller) =>
  ((await ok(get('/notices?pageSize=50', caller))).items as Notice[]).some((row) => row.id === id);
const rings = async (title: string, caller: Caller) =>
  ((await ok(get('/notifications', caller))) as AppNotification[]).some((row) =>
    row.title.en.includes(title),
  );

/** What Zerosoft26 agreed with the school. The records of the school stay as they are. */
const plan = (edit: (modules: WorkspaceId[]) => WorkspaceId[]) =>
  changePlatform(testBrowser, ({ tenants }) => {
    const tenant = tenants.find(({ slug }) => slug === 'rajarbag')!;
    tenant.modules = edit(tenant.modules);
  });
const close = (id: WorkspaceId) => plan((modules) => modules.filter((item) => item !== id));
const reopen = (id: WorkspaceId) => plan((modules) => [...modules, id]);

describe('a teacher who is also a parent', () => {
  beforeEach(() =>
    change((school) => {
      const memberId = school.members.find(({ userId }) => userId === 'usr_nasrin')!.id;
      const link = school.guardianLinks.find(
        (row) => row.studentId === 'std_rajarbag_tahmid' && row.status === 'verified',
      )!;
      school.guardianLinks.push({ ...link, id: 'lnk_parent', memberId, primary: false });
      school.assignments.push({
        ...school.assignments.find((row) => row.role === 'guardian')!,
        id: 'asg_parent',
        memberId,
      });
    }),
  );

  it('reads notices for guardians only while the guardian module is open', async () => {
    const whole = { sectionIds: [], title: { en: 'For parents', bn: 'অভিভাবকের জন্য' } };
    const parents = await moved(await draft(whole), 'publish');
    const section = await moved(await draft(), 'publish');
    const staff = await moved(await draft({ audience: 'staff', sectionIds: [] }), 'publish');
    const everyone = await moved(await draft({ audience: 'everyone', sectionIds: [] }), 'publish');
    const before = await session(nasrin);
    expect(before.membership!.audiences).toEqual(expect.arrayContaining(['staff', 'guardians']));
    expect(await rings('For parents', nasrin)).toBe(true);
    for (const row of [parents, section, staff, everyone]) {
      expect(await reads(row.id, nasrin)).toBe(true);
    }

    close('guardian');
    expect(await status('/me/children', nasrin)).toBe(403);
    for (const row of [parents, section]) expect(await reads(row.id, nasrin)).toBe(false);
    expect(await rings('For parents', nasrin)).toBe(false);
    // What she has as a teacher stays, and so does the record of her other role.
    for (const row of [staff, everyone]) expect(await reads(row.id, nasrin)).toBe(true);
    expect(await status('/me/teaching-day', nasrin)).toBe(200);
    const closed = await session(nasrin);
    expect(closed.membership!.audiences).toEqual(['staff']);
    expect(closed.membership!.assignments).toEqual(before.membership!.assignments);
    expect(closed.membership!.grants).toEqual(
      expect.arrayContaining(
        before.membership!.grants.filter(({ permission }) => permission.startsWith('attendance.')),
      ),
    );
    // Open pages and saved answers have to notice the difference.
    expect(closed.accessVersion).not.toBe(before.accessVersion);

    reopen('guardian');
    for (const row of [parents, section]) expect(await reads(row.id, nasrin)).toBe(true);
    expect(await session(nasrin)).toEqual(before);
  });

  it('gets a message as staff, and none as a guardian, while the module is closed', async () => {
    close('guardian');
    const out = await moved(
      await draft({ audience: 'everyone', sectionIds: [], channels: ['push'] }),
      'publish',
    );
    const sent = data().deliveries.filter(({ sourceId }) => sourceId === out.id);
    expect(sent.map(({ userId }) => userId)).toContain('usr_nasrin');
    expect(sent.map(({ userId }) => userId)).not.toContain('usr_shirin');
    expect(out.reach.guardians).toBe(0);
  });
});

describe('a right that was delegated', () => {
  const delegate = (giver: Caller) =>
    ok(
      post(
        '/access/assignments',
        {
          memberId: 'mbr_rajarbag_selina',
          role: 'delegated_admin',
          scope: { kind: 'institution' },
          permissions: ['students.view', 'finance.view'],
          endsOn: '2026-12-31',
          reason: 'Helps in the office',
        },
        giver,
      ),
      201,
    );
  /** Leaves the principal with no second role that gives the same rights. */
  const onlyPrincipal = () =>
    change((school) => {
      const { id } = school.members.find(({ userId }) => userId === 'usr_mahbub')!;
      school.assignments = school.assignments.filter(
        (row) => row.memberId !== id || row.role === 'principal',
      );
    });

  it('ends with the module that gives it to whoever delegated it, and returns', async () => {
    onlyPrincipal();
    const { id } = await delegate(mahbub);
    const state = async () =>
      (
        (await ok(get('/access/assignments?pageSize=100', farhana))).items as {
          id: string;
          status: string;
        }[]
      ).find((row) => row.id === id)!.status;
    for (const caller of [mahbub, selina]) expect(await status('/students', caller)).toBe(200);
    expect(await state()).toBe('active');

    close('leadership');
    for (const caller of [mahbub, selina]) expect(await status('/students', caller)).toBe(403);
    expect(await state()).toBe('paused');
    // Her own work does not come from the principal.
    expect(await status('/inventory/items', selina)).toBe(200);

    reopen('leadership');
    for (const caller of [mahbub, selina]) expect(await status('/students', caller)).toBe(200);
    expect(await state()).toBe('active');
  });

  it('stays when whoever delegated it holds it through another open role', async () => {
    await delegate(mahbub);
    close('leadership');
    expect(await status('/students', selina)).toBe(200);
  });

  it('follows the module of the right itself, one right at a time', async () => {
    await delegate(farhana);
    expect(can(await session(selina), 'finance.view')).toBe(true);
    close('finance');
    const closed = await session(selina);
    expect(can(closed, 'finance.view')).toBe(false);
    expect(can(closed, 'students.view')).toBe(true);
  });

  it('can still be ended, and accounts managed, while a module is closed', async () => {
    const { id } = await delegate(farhana);
    close('finance');
    const path = `/access/assignments/${id}/revoke`;
    expect((await ok(post(path, { reason: 'Done' }, farhana))).status).toBe('revoked');
    const member = await ok(get('/members/mbr_rajarbag_jahangir', farhana));
    expect(member.manageable).toBe(true);
  });
});

describe('messages while the guardian module is closed', () => {
  const of = (sourceId: string) => data().deliveries.filter((row) => row.sourceId === sourceId);
  const retry = (ids: string[]) =>
    post('/communications/deliveries/retry', { submissionKey: key(), deliveryIds: ids }, farhana);

  it('are not sent for a notice whose day comes, and the notice is kept', async () => {
    const planned = await moved(await draft({ publishOn: '2026-11-19' }), 'publish');
    close('guardian');
    clock.now = '2026-11-19T09:00:00+06:00';
    expect(await status('/notices', shirin)).toBe(403);
    expect((await noticeOf(planned.id, farhana)).stage).toBe('published');
    expect(of(planned.id)).toEqual([]);

    reopen('guardian');
    expect(await reads(planned.id, shirin)).toBe(true);
    const next = await moved(
      await draft({ publishOn: '2026-11-19', title: { en: 'Next', bn: 'পরেরটি' } }),
      'publish',
    );
    expect(of(next.id).map(({ userId }) => userId)).toContain('usr_shirin');
  });

  it('count nobody, so a notice for guardians alone cannot go out', async () => {
    const row = await draft();
    expect(row.reach.people).toBeGreaterThan(0);
    close('guardian');
    expect((await noticeOf(row.id, farhana)).reach.people).toBe(0);
    const answer = await step(row, 'publish');
    expect(answer).toMatchObject({ status: 409, body: { fields: { audience: 'nobody_reached' } } });
    reopen('guardian');
    expect((await moved(row, 'publish')).stage).toBe('published');
  });

  it('are not tried again, and those of before stay as they were', async () => {
    const out = await moved(await draft({ channels: ['push', 'sms'] }), 'publish');
    const ids = of(out.id)
      .filter(({ userId }) => userId === 'usr_shirin')
      .map(({ id }) => id);
    expect(ids).toHaveLength(2);
    change((school) => {
      for (const row of school.deliveries) {
        if (ids.includes(row.id)) Object.assign(row, { status: 'failed', attempts: 1 });
      }
    });
    const before = of(out.id);
    close('guardian');
    expect((await deliveries(farhana, `sourceId=${out.id}`)).items).toHaveLength(before.length);
    expect(of(out.id)).toEqual(before);
    expect((await ok(retry([ids[0]!]))).stopped).toBe(1);
    expect(of(out.id).find(({ id }) => id === ids[0])).toMatchObject({
      status: 'stopped',
      attempts: 1,
    });

    reopen('guardian');
    expect((await ok(retry([ids[1]!]))).stopped).toBe(0);
    expect(of(out.id).find(({ id }) => id === ids[1])!.attempts).toBe(2);
  });

  it('about a report for guardians follow the same rule', async () => {
    change((school) => {
      school.aiDrafts.push({
        id: 'aid_report',
        tool: 'guardian_report',
        status: 'published',
        studentId: 'std_rajarbag_tahmid',
        sectionId: 'c9-b',
        publication: { publishedAt: clock.now, recipients: 1 },
      } as AiReportDraftRow);
    });
    await deliveries(farhana);
    const report = of('aid_report').find(({ userId }) => userId === 'usr_shirin')!;
    const again = () =>
      change((school) => {
        school.deliveries = school.deliveries.filter(({ source }) => source !== 'guardian_report');
        school.sentSources = school.sentSources.filter((id) => !id.startsWith('guardian_report:'));
      });
    again();
    close('guardian');
    await deliveries(farhana);
    expect(of(report.sourceId)).toEqual([]);
    // Publishing another one is refused for the same reason: nobody could open it.
    expect(readersOf(data(), 'std_rajarbag_tahmid')).toBe(0);

    change((school) => {
      school.deliveries.push({ ...report, status: 'failed', attempts: 1 });
    });
    expect((await ok(retry([report.id]))).stopped).toBe(1);

    reopen('guardian');
    expect(readersOf(data(), 'std_rajarbag_tahmid')).toBeGreaterThan(0);
    again();
    await deliveries(farhana);
    expect(of(report.sourceId).map(({ userId }) => userId)).toContain('usr_shirin');
  });

  it('reach staff as before', async () => {
    close('guardian');
    const out = await moved(await draft({ audience: 'staff', sectionIds: [] }), 'publish');
    expect(out.reach.staff).toBeGreaterThan(0);
    // Everybody but the author.
    expect(of(out.id)).toHaveLength(out.reach.people - 1);
    expect(await reads(out.id, nasrin)).toBe(true);
  });
});
