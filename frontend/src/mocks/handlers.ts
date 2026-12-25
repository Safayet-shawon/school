import { delay, http, HttpResponse } from 'msw';
import type {
  ApprovalDecision,
  ApprovalStatus,
  CoverRequest,
  LoginRequest,
  NoticeDraft,
  PasswordReset,
  Problem,
  ProblemCode,
  RecoveryRequest,
  Session,
  ShiftFilter,
} from '@/api/types';
import { demoCookies, type NetworkCondition } from '@/config/demo';
import { can, type Permission } from '@/platform/access/permissions';
import { demoAccounts, demoPassword, demoRecoveryCode, findSession } from './fixtures/accounts';
import { findInstitution } from './fixtures/institutions';
import { attendanceReport, dashboardSummary, demoDate, demoNow } from './fixtures/school';
import { storeFor } from './store';

const url = (path: string) => `*/api/v1${path}`;
const latency: Record<NetworkCondition, number> = {
  normal: 220,
  slow: 2600,
  failing: 400,
  empty: 220,
};

type Cookies = Record<string, string | undefined>;

function problem(status: number, code: ProblemCode, title: string, fields?: Problem['fields']) {
  const body: Problem = { status, code, title, ...(fields ? { fields } : {}) };
  return HttpResponse.json(body, {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

interface Context {
  slug: string;
  session: Session;
  empty: boolean;
}

/** Applies the simulated network, then requires a signed-in account, then a permission. */
async function open(cookies: Cookies, permission?: Permission): Promise<Context | Response> {
  const condition = (cookies[demoCookies.network] ?? 'normal') as NetworkCondition;
  await delay(process.env.NODE_ENV === 'test' ? 0 : (latency[condition] ?? latency.normal));
  if (condition === 'failing') return problem(503, 'server_error', 'Simulated outage');
  const session = findSession(cookies[demoCookies.account]);
  if (!session) return problem(401, 'session_expired', 'Sign in again');
  if (permission && !session.roles.some((role) => can(role, permission))) {
    return problem(403, 'forbidden', `Requires ${permission}`);
  }
  return {
    slug: findInstitution(cookies[demoCookies.tenant]).slug,
    session,
    empty: condition === 'empty',
  };
}

function paginate<T>(items: T[], request: Request) {
  const params = new URL(request.url).searchParams;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.get('pageSize')) || 20));
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    pageInfo: { page, pageSize, total: items.length },
  };
}

/** crypto.randomUUID is missing on plain http, for example a phone on the same Wi-Fi. */
let created = 0;
const nextId = (prefix: string) => `${prefix}_new_${(created += 1)}`;

const failedAttempts = new Map<string, number>();
const maxAttempts = 5;

const authHandlers = [
  http.get(url('/institution'), ({ cookies }) =>
    HttpResponse.json(findInstitution(cookies[demoCookies.tenant])),
  ),

  http.get(url('/session'), ({ cookies }) => {
    const session = findSession(cookies[demoCookies.account]);
    return session ? HttpResponse.json(session) : problem(401, 'session_expired', 'Sign in again');
  }),

  http.post(url('/auth/login'), async ({ request, cookies }) => {
    const { institutionalId, password } = (await request.json()) as LoginRequest;
    await delay(process.env.NODE_ENV === 'test' ? 0 : 700);
    if (cookies[demoCookies.network] === 'failing') {
      return problem(503, 'server_error', 'Simulated outage');
    }
    const id = institutionalId.trim().toUpperCase();
    const attempts = failedAttempts.get(id) ?? 0;
    if (attempts >= maxAttempts) return problem(423, 'account_locked', 'Too many attempts');
    const account = demoAccounts.find((item) => item.user.institutionalId === id);
    if (!account || password !== demoPassword) {
      failedAttempts.set(id, attempts + 1);
      return problem(401, 'invalid_credentials', 'ID or password is wrong');
    }
    failedAttempts.delete(id);
    return HttpResponse.json(account);
  }),

  http.post(url('/auth/logout'), () => new HttpResponse(null, { status: 204 })),

  http.post(url('/auth/recovery-requests'), async ({ request }) => {
    (await request.json()) as RecoveryRequest;
    await delay(process.env.NODE_ENV === 'test' ? 0 : 600);
    return HttpResponse.json({ reference: 'rcv_demo', expiresInMinutes: 10 }, { status: 202 });
  }),

  http.post(url('/auth/password-resets'), async ({ request }) => {
    const body = (await request.json()) as PasswordReset;
    await delay(process.env.NODE_ENV === 'test' ? 0 : 600);
    if (body.code !== demoRecoveryCode) {
      return problem(422, 'validation_failed', 'The code is wrong', { code: 'invalid' });
    }
    return new HttpResponse(null, { status: 204 });
  }),
];

const dashboardHandlers = [
  http.get(url('/dashboard/summary'), async ({ cookies }) => {
    const context = await open(cookies, 'dashboard.view');
    if (context instanceof Response) return context;
    const pending = storeFor(context.slug).approvals.filter((item) => item.status === 'pending');
    return HttpResponse.json(
      dashboardSummary(context.slug, {
        pending: pending.length,
        dueToday: pending.filter((item) => item.dueToday).length,
      }),
    );
  }),

  http.get(url('/dashboard/school-day'), async ({ cookies }) => {
    const context = await open(cookies, 'dashboard.view');
    if (context instanceof Response) return context;
    return HttpResponse.json(storeFor(context.slug).schoolDay);
  }),

  http.get(url('/dashboard/attendance'), async ({ cookies, request }) => {
    const context = await open(cookies, 'attendance.view');
    if (context instanceof Response) return context;
    const shift = (new URL(request.url).searchParams.get('shift') ?? 'all') as ShiftFilter;
    const report = attendanceReport(context.slug, shift);
    return HttpResponse.json(context.empty ? { ...report, days: [], classes: [] } : report);
  }),

  http.get(url('/activity'), async ({ cookies }) => {
    const context = await open(cookies, 'dashboard.view');
    if (context instanceof Response) return context;
    return HttpResponse.json(context.empty ? [] : storeFor(context.slug).activity.slice(0, 6));
  }),

  http.post(url('/cover-assignments'), async ({ cookies, request }) => {
    const context = await open(cookies, 'cover.assign');
    if (context instanceof Response) return context;
    const { lessonId, teacherId } = (await request.json()) as CoverRequest;
    const store = storeFor(context.slug);
    const lesson = store.schoolDay.uncovered.find((item) => item.id === lessonId);
    const teacher = store.schoolDay.availableTeachers.find((item) => item.id === teacherId);
    if (!lesson || !teacher) return problem(409, 'conflict', 'Already covered or teacher busy');
    store.schoolDay = {
      ...store.schoolDay,
      lessonsRunning: store.schoolDay.lessonsRunning + 1,
      uncovered: store.schoolDay.uncovered.filter((item) => item !== lesson),
      availableTeachers: store.schoolDay.availableTeachers.filter((item) => item !== teacher),
    };
    store.activity.unshift({
      id: nextId('act'),
      kind: 'staff',
      actor: context.session.user.name,
      summary: {
        en: `sent ${teacher.name.en} to cover ${lesson.className.en}`,
        bn: `${lesson.className.bn}-এ ${teacher.name.bn}-কে বদলি শিক্ষক দিয়েছেন`,
      },
      at: demoNow,
    });
    return HttpResponse.json(store.schoolDay);
  }),
];

const recordHandlers = [
  http.get(url('/approvals'), async ({ cookies, request }) => {
    const context = await open(cookies, 'approvals.view');
    if (context instanceof Response) return context;
    const status = new URL(request.url).searchParams.get('status') as ApprovalStatus | null;
    const items = context.empty
      ? []
      : storeFor(context.slug).approvals.filter((item) => !status || item.status === status);
    return HttpResponse.json(paginate(items, request));
  }),

  http.post(url('/approvals/:approvalId/decision'), async ({ cookies, params, request }) => {
    const context = await open(cookies, 'approvals.decide');
    if (context instanceof Response) return context;
    const { decision, reason } = (await request.json()) as ApprovalDecision;
    if (decision === 'declined' && !reason?.trim()) {
      return problem(422, 'validation_failed', 'A reason is required', { reason: 'required' });
    }
    const approval = storeFor(context.slug).approvals.find((item) => item.id === params.approvalId);
    if (!approval) return problem(404, 'not_found', 'No such request');
    if (approval.status !== 'pending') return problem(409, 'conflict', 'Already decided');
    approval.status = decision;
    approval.dueToday = false;
    if (reason) approval.reason = reason;
    storeFor(context.slug).activity.unshift({
      id: nextId('act'),
      kind: 'approval',
      actor: context.session.user.name,
      summary: {
        en: `${decision} “${approval.title.en}”`,
        bn: `“${approval.title.bn}” ${decision === 'approved' ? 'অনুমোদন করেছেন' : 'প্রত্যাখ্যান করেছেন'}`,
      },
      at: demoNow,
    });
    return HttpResponse.json(approval);
  }),

  http.get(url('/notices'), async ({ cookies, request }) => {
    const context = await open(cookies, 'notices.view');
    if (context instanceof Response) return context;
    return HttpResponse.json(
      paginate(context.empty ? [] : storeFor(context.slug).notices, request),
    );
  }),

  http.post(url('/notices'), async ({ cookies, request }) => {
    const context = await open(cookies, 'notices.publish');
    if (context instanceof Response) return context;
    const draft = (await request.json()) as NoticeDraft;
    if (draft.publishOn < demoDate) {
      return problem(422, 'validation_failed', 'Date is in the past', { publishOn: 'past' });
    }
    const store = storeFor(context.slug);
    const notice = {
      id: nextId('ntc'),
      title: { en: draft.title, bn: draft.title },
      body: { en: draft.body, bn: draft.body },
      audience: draft.audience,
      publishedOn: draft.publishOn,
      important: draft.important,
      author: context.session.user.name,
    };
    store.notices.unshift(notice);
    store.activity.unshift({
      id: nextId('act'),
      kind: 'notice',
      actor: context.session.user.name,
      summary: { en: `published “${draft.title}”`, bn: `“${draft.title}” প্রকাশ করেছেন` },
      at: demoNow,
    });
    return HttpResponse.json(notice, { status: 201 });
  }),

  http.get(url('/notifications'), async ({ cookies }) => {
    const context = await open(cookies);
    if (context instanceof Response) return context;
    const mayApprove = context.session.roles.some((role) => can(role, 'approvals.view'));
    const items = storeFor(context.slug).notifications.filter(
      (item) => mayApprove || item.target === 'notices',
    );
    return HttpResponse.json(context.empty ? [] : items);
  }),

  http.post(url('/notifications/read'), async ({ cookies, request }) => {
    const context = await open(cookies);
    if (context instanceof Response) return context;
    const { ids } = (await request.json()) as { ids: string[] };
    for (const item of storeFor(context.slug).notifications) {
      if (ids.includes(item.id)) item.read = true;
    }
    return new HttpResponse(null, { status: 204 });
  }),
];

export const handlers = [...authHandlers, ...dashboardHandlers, ...recordHandlers];
