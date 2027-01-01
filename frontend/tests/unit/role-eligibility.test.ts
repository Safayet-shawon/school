// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import type { AccessRequest, RoleId, Scope } from '@/api/types';
import { roleFits, roleTemplates } from '@/mocks/access';
import { changeDataset, readDataset } from '@/mocks/data/store';
import type { AssignmentRow } from '@/mocks/data/types';
import { leavesNobody } from '@/mocks/rules/access';
import { call, read, send, setUpMockApi, testBrowser } from './mock-api';

setUpMockApi();

const admin = { account: 'usr_farhana' };
const principal = { account: 'usr_mahbub' };
const whole: Scope = { kind: 'institution' };
const member = (person: string) => `mbr_rajarbag_${person}`;
const snapshot = () => structuredClone(readDataset(testBrowser, 'rajarbag'));
const answerOf = async (response: Response) => ({
  status: response.status,
  body: await response.json(),
});
const give = async (request: AccessRequest, caller = admin) =>
  answerOf(await send('/access/assignments', request, caller));
const preview = async (request: AccessRequest, caller = admin) =>
  answerOf(await send('/access/preview', request, caller));

const staffRoles = (Object.keys(roleTemplates) as RoleId[]).filter(
  (role) => role !== 'student' && role !== 'guardian',
);
const scopeOf: Partial<Record<RoleId, Scope>> = {
  class_teacher: { kind: 'sections', sectionIds: ['c9-c'] },
  subject_teacher: { kind: 'subject', subjectId: 'mathematics', sectionIds: ['c9-c'] },
};
const requestFor = (memberId: string, role: RoleId): AccessRequest => ({
  memberId,
  role,
  scope: scopeOf[role] ?? whole,
  ...(role === 'delegated_admin'
    ? { permissions: ['academics.view', 'students.view'], endsOn: '2026-12-31' }
    : {}),
  reason: 'Helps in the office',
});

const families = [
  ['student', 'tahmid'],
  ['guardian', 'shirin'],
] as const;

/** Pages that only staff may read, with one for each kind of record. */
const administrative = [
  '/members',
  '/access/roles',
  '/access/assignments',
  '/students',
  '/admissions/applications',
  '/audit',
  '/academics/years',
];

describe.each(families)('the account of a %s', (category, person) => {
  const memberId = member(person);
  const own = { account: `usr_${person}` };

  it.each(staffRoles)('cannot be given the role %s, and nothing is saved', async (role) => {
    const before = snapshot();
    const session = await read('/session', own);
    const request = requestFor(memberId, role);

    const shown = await preview(request);
    expect(shown.status).toBe(200);
    expect(shown.body).toMatchObject({
      refusals: [{ code: 'account_not_eligible' }],
      grants: [],
    });

    for (const caller of [admin, principal]) {
      const { status, body } = await give(request, caller);
      expect(status).toBe(403);
      expect(body).toMatchObject({
        code: 'escalation',
        fields: { request: 'account_not_eligible' },
      });
    }

    // Grants, records, counters, notifications and history: all exactly as they were.
    expect(snapshot()).toEqual(before);
    expect(await read('/session', own)).toEqual(session);
  });

  it('opens no administrative page after such an attempt', async () => {
    await give(requestFor(memberId, 'school_admin'));
    for (const path of administrative) {
      expect([path, (await call(path, admin)).status]).toEqual([path, 200]);
      expect([path, (await call(path, own)).status]).toEqual([path, 403]);
    }
  });

  it('is refused as well when it is only invited or suspended', async () => {
    for (const status of ['invited', 'suspended'] as const) {
      changeDataset(testBrowser, 'rajarbag', (data) => {
        data.members.find((row) => row.id === memberId)!.status = status;
      });
      const before = snapshot();
      const request = requestFor(memberId, 'school_admin');
      expect((await give(request)).status).toBe(403);
      const { refusals } = (await preview(request)).body;
      expect(refusals).toContainEqual({ code: 'account_not_eligible' });
      expect(snapshot()).toEqual(before);
    }
  });

  describe('with a staff role already in the records', () => {
    const wrong: AssignmentRow = {
      id: 'asg_wrong',
      memberId,
      role: 'school_admin',
      scope: whole,
      grantedById: 'usr_farhana',
      grantedAt: '2026-11-16T09:00:00+06:00',
    };
    beforeEach(() =>
      changeDataset(testBrowser, 'rajarbag', (data) => {
        data.assignments.push(structuredClone(wrong));
      }),
    );

    it('gets nothing from it', async () => {
      const { membership } = await read('/session', own);
      expect(membership.assignments.map((item: AssignmentRow) => item.role)).toEqual([category]);
      for (const path of administrative) {
        expect([path, (await call(path, own)).status]).toEqual([path, 403]);
      }
      const attempt = await give(requestFor(member('anis'), 'general_staff'), own);
      expect(attempt.status).toBe(403);
    });

    it('is shown to be paused, and an administrator can end it', async () => {
      const page = await read('/access/assignments?pageSize=100&role=school_admin', admin);
      const found = page.items.find((item: { id: string }) => item.id === wrong.id);
      expect(found.status).toBe('paused');
      const ended = await answerOf(
        await send(`/access/assignments/${wrong.id}/revoke`, { reason: 'A mistake' }, admin),
      );
      expect(ended).toMatchObject({ status: 200, body: { status: 'revoked' } });
    });

    it('does not count as someone who can still manage access', () => {
      const data = snapshot();
      const farhana = member('farhana');
      data.assignments = data.assignments.filter(
        (row) => row.id === wrong.id || (row.memberId === farhana && row.role === 'school_admin'),
      );
      expect(leavesNobody(data, {})).toBe(false);
      expect(leavesNobody(data, { memberId: farhana })).toBe(true);
    });
  });
});

describe('staff accounts', () => {
  it.each(staffRoles)('can still be given the role %s', async (role) => {
    const request = requestFor(member('golam'), role);
    const { body } = await preview(request);
    expect(body.refusals).toEqual([]);
    expect(body.grants.length).toBeGreaterThan(0);

    const before = snapshot();
    const given = await give(request);
    expect(given.status).toBe(201);
    expect(given.body).toMatchObject({ role, status: 'active' });
    const after = snapshot();
    expect(after.assignments).toHaveLength(before.assignments.length + 1);
    expect(after.notifications).toHaveLength(before.notifications.length + 1);
    const { membership } = await read('/session', { account: 'usr_golam' });
    expect(membership.grants).toEqual(expect.arrayContaining(body.grants));
  });

  it('keep a guardian role beside their own work', async () => {
    const own = { account: 'usr_golam' };
    const before = await read('/session', own);
    changeDataset(testBrowser, 'rajarbag', (data) => {
      data.assignments.push({
        id: 'asg_parent',
        memberId: member('golam'),
        role: 'guardian',
        scope: whole,
        grantedById: 'usr_farhana',
        grantedAt: '2026-11-16T09:00:00+06:00',
      });
    });
    const { membership } = await read('/session', own);
    const roles = membership.assignments.map((item: AssignmentRow) => item.role);
    expect(roles).toContain('guardian');
    expect(roles).toHaveLength(before.membership.assignments.length + 1);
  });

  it('cannot be given a student or guardian role by hand', async () => {
    for (const role of ['student', 'guardian'] as const) {
      const before = snapshot();
      const request = { memberId: member('golam'), role, scope: whole };
      expect((await preview(request)).body.refusals).toEqual([{ code: 'role_not_assignable' }]);
      expect((await give(request)).status).toBe(403);
      expect(snapshot()).toEqual(before);
    }
  });
});

describe('preview and assignment', () => {
  const people = ['tahmid', 'shirin', 'golam', 'anis', 'farhana', 'rubina'];
  it.each(people)('always give the same answer about %s', async (person) => {
    const requests = [...staffRoles, 'student' as const, 'guardian' as const].map((role) =>
      requestFor(member(person), role),
    );
    for (const request of requests) {
      const { refusals } = (await preview(request)).body as {
        refusals: { code: string; permission?: string }[];
      };
      const { status, body } = await give(request);
      expect(status === 201).toBe(refusals.length === 0);
      if (refusals.length > 0) {
        expect(body.fields).toEqual(
          Object.fromEntries(
            refusals.map(({ code, permission }) => [permission ?? 'request', code]),
          ),
        );
      }
    }
  });
});

it('no sample record gives an account a role that does not belong on it', () => {
  for (const school of ['rajarbag', 'shapla', 'meghna']) {
    const data = readDataset(testBrowser, school);
    const categories = new Map(data.members.map((row) => [row.id, row.category]));
    const wrong = data.assignments.filter(
      (row) => !roleFits(categories.get(row.memberId)!, row.role),
    );
    expect(wrong).toEqual([]);
  }
});
