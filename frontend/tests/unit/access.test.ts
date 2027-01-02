// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/api/query-keys';
import type { Permission, Session } from '@/api/types';
import { resolveGrants, roleTemplates } from '@/mocks/access';
import { clock } from '@/mocks/clock';
import { accountsAt, sessionAt, suspendedAt } from '@/mocks/fixtures/accounts';
import { institutions } from '@/mocks/fixtures/institutions';
import { contextKey } from '@/platform/access/context';
import { canEverywhere, canOnPlatform, reachesShift } from '@/platform/access/permissions';
import { navItemsFor, pathForNotification, pathForTarget } from '@/platform/navigation/nav-items';
import {
  workspaceBySlug,
  workspaceOfRole,
  workspaces,
  workspacesFor,
} from '@/platform/navigation/workspaces';
import { homePath } from '@/platform/session/client';
import { call, read, send, setUpMockApi } from './mock-api';

setUpMockApi();

const at = (slug: string, user: string) => sessionAt(slug, user)!;
const admin = at('rajarbag', 'usr_farhana');
const delegated = at('rajarbag', 'usr_kamrul');
const assistantHead = at('rajarbag', 'usr_lutfor');
const teacher = at('rajarbag', 'usr_nasrin');
const platform = at('rajarbag', 'usr_platform');
const permissions = (session: Session) => [
  ...new Set(session.membership?.grants.map((grant) => grant.permission)),
];
const slugs = (session: Session) => workspacesFor(session).map((item) => item.slug);

describe('memberships', () => {
  it('gives one person a separate place at each school', () => {
    const elsewhere = at('meghna', 'usr_farhana');
    expect(slugs(admin)).toEqual(['admin', 'hr']);
    expect(slugs(elsewhere)).toEqual(['admin']);
    expect(elsewhere.membership!.id).not.toBe(admin.membership!.id);
    expect(elsewhere.user).toEqual(admin.user);
  });

  it('opens nothing at a school the person does not belong to', async () => {
    const stranger = at('shapla', 'usr_tahmid');
    expect(stranger.membership).toBeNull();
    expect(homePath(stranger)).toBe('/unauthorized');
    const response = await call('/dashboard/summary', { account: 'usr_kamrul', tenant: 'shapla' });
    expect(response.status).toBe(403);
  });

  it('gives a suspended member no access', async () => {
    const [suspended] = suspendedAt('meghna');
    expect(suspended!.membership!.grants).toEqual([]);
    const caller = { account: suspended!.user.id, tenant: 'meghna' };
    expect((await call('/notices', caller)).status).toBe(403);
    const response = await send(
      '/auth/login',
      { institutionalId: 'TCH-5031', password: 'demo-pass-2026' },
      { tenant: 'meghna' },
    );
    expect(response.status).toBe(403);
  });

  it('gives every account at every school somewhere to start', () => {
    for (const institution of institutions) {
      for (const account of accountsAt(institution.slug)) {
        const main = workspacesFor(account)[0]!;
        expect(workspacesFor(account, institution)[0]).toBe(main);
        expect(homePath(account)).toBe(`/${main.slug}`);
      }
    }
  });
});

describe('roles and scopes', () => {
  it('limits an assistant head to their own shift', async () => {
    expect(reachesShift(assistantHead, 'attendance.view', 'day')).toBe(true);
    expect(reachesShift(assistantHead, 'attendance.view', 'morning')).toBe(false);
    expect(reachesShift(assistantHead, 'attendance.view', 'all')).toBe(false);
    const status = async (shift: string) =>
      (await call(`/dashboard/attendance?shift=${shift}`, { account: 'usr_lutfor' })).status;
    expect([await status('day'), await status('morning'), await status('all')]).toEqual([
      200, 403, 403,
    ]);
  });

  it('separates a class teacher’s section from a subject teacher’s', () => {
    const scopes = (permission: Permission) =>
      teacher.membership!.grants.filter((g) => g.permission === permission).map((g) => g.scope);
    // Since Phase 04 a subject teacher also takes attendance, for their own subject only.
    expect(scopes('attendance.view')).toEqual([
      { kind: 'sections', sectionIds: ['c9-b'] },
      { kind: 'subject', subjectId: 'mathematics', sectionIds: ['c9-a', 'c9-b', 'c10-a'] },
    ]);
    expect(scopes('students.view').map((scope) => scope.kind)).not.toContain('subject');
    expect(scopes('academics.view').map((scope) => scope.kind)).toEqual(['sections', 'subject']);
    expect(canEverywhere(teacher, 'attendance.view')).toBe(false);
    expect(canEverywhere(at('rajarbag', 'usr_sadia'), 'attendance.view')).toBe(false);
  });

  it('refuses a whole-school read to someone who holds it for one section', async () => {
    const caller = { account: 'usr_nasrin' };
    expect((await call('/dashboard/attendance?shift=all', caller)).status).toBe(403);
    expect((await call('/dashboard/summary', caller)).status).toBe(403);
  });

  it('lets one school change a role without changing the others', () => {
    const scope = { kind: 'institution' } as const;
    const grants = (slug: string) =>
      resolveGrants(slug, [{ id: 'a', role: 'exam_controller', scope }], () => false).map(
        (grant) => grant.permission,
      );
    expect(grants('meghna')).toContain('attendance.view');
    expect(grants('rajarbag')).not.toContain('attendance.view');
  });
});

describe('delegated administrators', () => {
  it('get exactly what was delegated', async () => {
    expect(permissions(delegated).sort()).toEqual([
      'attendance.view',
      'cover.assign',
      'dashboard.view',
      'notices.view',
      // Phase 10: everybody who works here reads their own duty, leave and payslips.
      'staff.self',
    ]);
    const caller = { account: 'usr_kamrul' };
    expect((await call('/dashboard/summary', caller)).status).toBe(200);
    expect(await read('/dashboard/summary', caller)).not.toHaveProperty('approvals');
    expect((await call('/approvals', caller)).status).toBe(403);
    expect((await send('/notices', {}, caller)).status).toBe(403);
  });

  it('lose it after the last day', async () => {
    clock.now = '2026-11-30T12:00:00+06:00';
    expect((await call('/dashboard/summary', { account: 'usr_kamrul' })).status).toBe(200);
    clock.now = '2026-12-01T00:00:00+06:00';
    expect((await call('/dashboard/summary', { account: 'usr_kamrul' })).status).toBe(403);
  });

  it('never get more than the person who delegated, or the right to delegate', () => {
    const assignment = {
      id: 'x',
      role: 'delegated_admin' as const,
      scope: { kind: 'institution' as const },
      delegation: {
        grantedBy: 'usr_someone',
        permissions: ['approvals.view', 'approvals.decide', 'access.delegate'] as Permission[],
        endsOn: '2026-12-31',
      },
    };
    const grants = resolveGrants(
      'rajarbag',
      [assignment],
      (_, permission) => permission !== 'approvals.decide',
    );
    expect(grants.map((grant) => grant.permission)).toEqual([
      'notices.view',
      'staff.self',
      'approvals.view',
    ]);
  });
});

describe('platform staff', () => {
  it('hold no school permission, and school staff hold no platform one', async () => {
    expect(platform.membership).toBeNull();
    expect(slugs(platform)).toEqual(['platform']);
    expect(canOnPlatform(platform, 'platform.institutions.view')).toBe(true);
    expect(canOnPlatform(admin, 'platform.institutions.view')).toBe(false);
    for (const path of ['/dashboard/summary', '/approvals', '/notices', '/activity']) {
      expect((await call(path, { account: 'usr_platform' })).status).toBe(403);
    }
  });

  it('see no school page in their menu', () => {
    const keys = navItemsFor(workspaceBySlug('platform')!, platform).map((item) => item.key);
    expect(keys).toEqual([
      'overview',
      ...[
        'tenants',
        'approvals',
        'subscriptions',
        'invoices',
        'plans',
        'tickets',
        'operations',
        'operators',
        'audit',
      ].map((key) => `platform_${key}`),
    ]);
    expect(institutions.some((item) => item.enabledWorkspaces.includes('platform' as never))).toBe(
      false,
    );
  });
});

describe('navigation', () => {
  it('has a workspace for every role', () => {
    expect(Object.keys(workspaceOfRole).sort()).toEqual(Object.keys(roleTemplates).sort());
    for (const slug of Object.values(workspaceOfRole)) expect(workspaceBySlug(slug)).toBeDefined();
    expect(new Set(workspaces.map((item) => item.slug)).size).toBe(workspaces.length);
  });

  it('shows a page only to people who may open it', () => {
    const keys = (session: Session) =>
      navItemsFor(workspacesFor(session)[0]!, session).map((item) => item.key);
    // Phase 10: at the end for everybody who works here, and for nobody else.
    const ownWork = [
      'my_work',
      'my_attendance',
      'my_leave',
      'my_tasks',
      'my_payslips',
      'my_assets',
    ];
    const assets = [
      'assets',
      'asset_register',
      'asset_registration',
      'asset_maintenance',
      'asset_verifications',
      'asset_disposals',
      'asset_history',
      'asset_reports',
      'asset_setup',
    ];
    expect(keys(admin)).toEqual([
      'overview',
      'approvals',
      'notices',
      'approval_centre',
      'analytics',
      'communications',
      'admission',
      'applications',
      'admission_settings',
      'students',
      'guardian_links',
      'promotions',
      'student_imports',
      'registers',
      'corrections',
      'discipline',
      'discipline_meetings',
      'discipline_reports',
      'exams',
      'exam_approvals',
      'exam_results',
      'exam_corrections',
      'finance_approvals',
      'inventory_approvals',
      'payroll_approvals',
      'academics',
      'timetables',
      'routines',
      'substitutes',
      'syllabus',
      'planning',
      'periods',
      'profile',
      'branding',
      'preferences',
      'campuses',
      'setup',
      'years',
      'shifts',
      'classes',
      'subjects',
      'rooms',
      'calendar',
      'people',
      'roles',
      'access',
      'policies',
      'imports',
      'activity',
      'ai_usage',
      ...assets,
      ...ownWork,
    ]);
    // Assigning a substitute was delegated, and Phase 03 gave that its page.
    expect(keys(delegated)).toEqual(['overview', 'notices', 'substitutes', ...ownWork]);
    expect(keys(teacher)).toEqual([
      'overview',
      'own_classes',
      'notices',
      'registers',
      'register_history',
      'corrections',
      'discipline',
      'own_exams',
      'own_duties',
      'exam_results',
      'exam_corrections',
      'exam_questions',
      'exam_papers',
      'routines',
      'syllabus',
      'planning',
      'ai',
      'ai_questions',
      'ai_lessons',
      'ai_insights',
      'ai_support',
      'ai_reports',
      'ai_drafts',
      'ai_history',
      'ai_usage',
      ...ownWork,
    ]);
    // Their own record, and nothing that belongs to staff.
    expect(keys(at('rajarbag', 'usr_tahmid'))).toEqual([
      'overview',
      'record',
      'own_fees',
      'own_notifications',
      'notices',
      'own_calendar',
      'own_routine',
      'own_homework',
      'own_subjects',
      'own_attendance',
      'own_exam_schedule',
      'own_results',
      'own_reports',
      'own_support',
    ]);
    expect(keys(at('rajarbag', 'usr_shirin'))).toEqual([
      'overview',
      'children',
      'school_messages',
      'own_requests',
      'own_notifications',
      'notices',
      'own_calendar',
    ]);
  });

  it('opens a notification where its page exists', () => {
    const principal = at('rajarbag', 'usr_mahbub');
    const own = workspacesFor(principal);
    expect(own.map((item) => item.slug)).toEqual(['leadership', 'admin']);
    expect(pathForTarget('approvals', own[0]!, own, principal)).toBe('/admin/approvals');
    expect(pathForTarget('notices', own[0]!, own, principal)).toBe('/leadership/notices');
    expect(pathForTarget('applications', own[0]!, own, principal)).toBe(
      '/admin/admission/applications',
    );
    expect(pathForTarget('guardian_links', own[0]!, own, principal)).toBe('/admin/guardians');
  });

  it('opens a note about fees at the fees of that child', () => {
    const shirin = at('rajarbag', 'usr_shirin');
    const own = workspacesFor(shirin);
    const open = (studentId?: string) =>
      pathForNotification({ kind: 'finance', target: 'children', studentId }, own[0]!, own, shirin);
    expect(open('std_rajarbag_s001')).toBe('/guardian/children/std_rajarbag_s001/fees');
    expect(open()).toBe('/guardian/children');
  });
});

describe('institution and person in every request', () => {
  const withContext = (context: string) => ({
    account: 'usr_farhana',
    headers: { 'X-Expected-Context': context },
  });

  it('accepts the screen’s own context', async () => {
    const response = await call('/dashboard/summary', withContext(contextKey(admin)));
    expect(response.status).toBe(200);
  });

  it('refuses a screen drawn for another person or school, and changes nothing', async () => {
    for (const context of [contextKey(delegated), contextKey(at('shapla', 'usr_farhana'))]) {
      const response = await send(
        '/approvals/apr_001/decision',
        { decision: 'approved' },
        withContext(context),
      );
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ code: 'context_changed' });
    }
    const pending = await read('/approvals?status=pending', { account: 'usr_farhana' });
    expect(pending.pageInfo.total).toBe(9);
  });

  it('cannot be used to choose a school', async () => {
    const session = await read('/session', withContext('inst_shapla/usr_farhana'));
    expect(session.institutionId).toBe(admin.institutionId);
  });

  it('puts cached records under the person and the school', () => {
    const people = [admin, delegated, at('shapla', 'usr_farhana')];
    const keys = people.map((session) => queryKeys(contextKey(session)).notifications);
    expect(new Set(keys.map((key) => JSON.stringify(key))).size).toBe(people.length);
  });
});
