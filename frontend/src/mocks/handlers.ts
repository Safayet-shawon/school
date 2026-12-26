import { delay, http, HttpResponse } from 'msw';
import type {
  ApprovalDecision,
  ApprovalStatus,
  Audience,
  CoverRequest,
  LocalizedText,
  LoginRequest,
  NoticeDraft,
  PasswordReset,
  Permission,
  Problem,
  ProblemCode,
  RecoveryRequest,
  Session,
  ShiftFilter,
} from '@/api/types';
import { demoCookies, type NetworkCondition } from '@/config/demo';
import { contextKey } from '@/platform/access/context';
import { can, canEverywhere, reachesShift } from '@/platform/access/permissions';
import { clock, today } from './clock';
import { changeDataset, readDataset } from './data/store';
import type { ActivityRecord, Dataset } from './data/types';
import {
  activityView,
  approvalView,
  newestFirst,
  noticeView,
  notificationsFor,
  receives,
  schoolDayView,
} from './data/views';
import {
  accountsAt,
  demoPassword,
  demoRecoveryCode,
  sessionAt,
  signInIdOf,
  suspendedAt,
} from './fixtures/accounts';
import { findInstitution } from './fixtures/institutions';
import { attendanceReport, dashboardSummary } from './fixtures/school';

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
  read: () => Dataset;
  change: <T>(change: (data: Dataset) => T) => T;
}

const slugOf = (cookies: Cookies) => findInstitution(cookies[demoCookies.tenant]).slug;
const sessionOf = (cookies: Cookies) =>
  sessionAt(slugOf(cookies), cookies[demoCookies.account], today());

/**
 * Applies the simulated network, then checks in order: signed in, the screen was
 * drawn for this person and institution, an active member here, and the permission.
 */
async function open(
  { cookies, request }: { cookies: Cookies; request: Request },
  permission: Permission | null,
  { everywhere = true } = {},
): Promise<Context | Response> {
  const condition = (cookies[demoCookies.network] ?? 'normal') as NetworkCondition;
  await delay(process.env.NODE_ENV === 'test' ? 0 : (latency[condition] ?? latency.normal));
  if (condition === 'failing') return problem(503, 'server_error', 'Simulated outage');
  const session = sessionOf(cookies);
  if (!session) return problem(401, 'session_expired', 'Sign in again');
  const expected = request.headers.get('X-Expected-Context');
  if (expected && expected !== contextKey(session)) {
    return problem(409, 'context_changed', 'The person or institution has changed');
  }
  if (session.membership?.status !== 'active') {
    return problem(403, 'forbidden', 'Not an active member of this institution');
  }
  const holds = everywhere ? canEverywhere : can;
  if (permission && !holds(session, permission)) {
    return problem(403, 'forbidden', `Requires ${permission}`);
  }
  const slug = slugOf(cookies);
  const owner = cookies[demoCookies.data];
  return {
    slug,
    session,
    empty: condition === 'empty',
    read: () => readDataset(owner, slug),
    change: (change) => changeDataset(owner, slug, change),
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

const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

function record(
  data: Dataset,
  session: Session,
  kind: ActivityRecord['kind'],
  summary: LocalizedText,
) {
  data.activity.unshift({
    id: nextId(data, 'act'),
    kind,
    actorId: session.user.id,
    summary,
    at: clock.now,
  });
}

/** A locked ID opens again after a while, or when the demo data is reset. */
const maxAttempts = 5;
const lockMs = 5 * 60 * 1000;

const authHandlers = [
  http.get(url('/institution'), ({ cookies }) =>
    HttpResponse.json(findInstitution(cookies[demoCookies.tenant])),
  ),

  http.get(url('/session'), ({ cookies }) => {
    const session = sessionOf(cookies);
    return session ? HttpResponse.json(session) : problem(401, 'session_expired', 'Sign in again');
  }),

  http.post(url('/auth/login'), async ({ request, cookies }) => {
    const { institutionalId, password } = (await request.json()) as LoginRequest;
    await delay(process.env.NODE_ENV === 'test' ? 0 : 700);
    if (cookies[demoCookies.network] === 'failing') {
      return problem(503, 'server_error', 'Simulated outage');
    }
    const id = institutionalId.trim().toUpperCase();
    const slug = slugOf(cookies);
    const owner = cookies[demoCookies.data];
    const failed = readDataset(owner, slug).failedLogins[id];
    const count = failed && Date.now() - failed.at < lockMs ? failed.count : 0;
    if (count >= maxAttempts) return problem(423, 'account_locked', 'Too many attempts');
    const matches = (item: Session) => signInIdOf(item) === id;
    if (password !== demoPassword || ![...accountsAt(slug), ...suspendedAt(slug)].some(matches)) {
      changeDataset(owner, slug, (data) => {
        data.failedLogins[id] = { count: count + 1, at: Date.now() };
      });
      return problem(401, 'invalid_credentials', 'ID or password is wrong');
    }
    if (failed) {
      changeDataset(owner, slug, (data) => {
        delete data.failedLogins[id];
      });
    }
    const account = accountsAt(slug, today()).find(matches);
    return account
      ? HttpResponse.json(account)
      : problem(403, 'forbidden', 'This membership is suspended');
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
  http.get(url('/dashboard/summary'), async (info) => {
    const context = await open(info, 'dashboard.view');
    if (context instanceof Response) return context;
    if (!can(context.session, 'approvals.view')) {
      return HttpResponse.json(dashboardSummary(context.slug));
    }
    const pending = context.read().approvals.filter((item) => item.status === 'pending');
    return HttpResponse.json(
      dashboardSummary(context.slug, {
        pending: pending.length,
        dueToday: pending.filter((item) => item.dueToday).length,
      }),
    );
  }),

  http.get(url('/dashboard/school-day'), async (info) => {
    const context = await open(info, 'dashboard.view');
    if (context instanceof Response) return context;
    return HttpResponse.json(schoolDayView(context.read()));
  }),

  http.get(url('/dashboard/attendance'), async (info) => {
    const context = await open(info, 'attendance.view', { everywhere: false });
    if (context instanceof Response) return context;
    const shift = (new URL(info.request.url).searchParams.get('shift') ?? 'all') as ShiftFilter;
    if (!reachesShift(context.session, 'attendance.view', shift)) {
      return problem(403, 'forbidden', `attendance.view does not reach shift "${shift}"`);
    }
    const report = attendanceReport(context.slug, shift);
    return HttpResponse.json(context.empty ? { ...report, days: [], classes: [] } : report);
  }),

  http.get(url('/activity'), async (info) => {
    const context = await open(info, 'dashboard.view');
    if (context instanceof Response) return context;
    const data = context.read();
    return HttpResponse.json(
      context.empty ? [] : data.activity.slice(0, 6).map((item) => activityView(data, item)),
    );
  }),

  http.post(url('/cover-assignments'), async (info) => {
    const context = await open(info, 'cover.assign');
    if (context instanceof Response) return context;
    const { lessonId, teacherId } = (await info.request.json()) as CoverRequest;
    return context.change((data) => {
      const day = schoolDayView(data);
      const lesson = day.uncovered.find((item) => item.id === lessonId);
      const teacher = day.availableTeachers.find((item) => item.id === teacherId);
      if (!lesson || !teacher) return problem(409, 'conflict', 'Already covered or teacher busy');
      data.covers.push({ lessonId, teacherId, assignedById: context.session.user.id });
      record(data, context.session, 'staff', {
        en: `sent ${teacher.name.en} to cover ${lesson.className.en}`,
        bn: `${lesson.className.bn}-এ ${teacher.name.bn}-কে বদলি শিক্ষক দিয়েছেন`,
      });
      return HttpResponse.json(schoolDayView(data));
    });
  }),
];

const audiences: readonly Audience[] = ['everyone', 'students', 'guardians', 'staff'];

function noticeProblems(draft: NoticeDraft): Record<string, string> {
  const fields: Record<string, string> = {};
  const title = draft.title?.trim() ?? '';
  const body = draft.body?.trim() ?? '';
  if (!title || title.length > 90) fields.title = 'length';
  if (!body || body.length > 4000) fields.body = 'length';
  if (!audiences.includes(draft.audience)) fields.audience = 'unknown';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.publishOn)) fields.publishOn = 'invalid';
  else if (draft.publishOn < today()) fields.publishOn = 'past';
  return fields;
}

const recordHandlers = [
  http.get(url('/approvals'), async (info) => {
    const context = await open(info, 'approvals.view');
    if (context instanceof Response) return context;
    const status = new URL(info.request.url).searchParams.get('status') as ApprovalStatus | null;
    const data = context.read();
    const items = context.empty
      ? []
      : data.approvals.filter((item) => !status || item.status === status);
    return HttpResponse.json(
      paginate(
        items.map((item) => approvalView(data, item)),
        info.request,
      ),
    );
  }),

  http.post(url('/approvals/:approvalId/decision'), async (info) => {
    const context = await open(info, 'approvals.decide');
    if (context instanceof Response) return context;
    const { decision, reason } = (await info.request.json()) as ApprovalDecision;
    if (decision === 'declined' && !reason?.trim()) {
      return problem(422, 'validation_failed', 'A reason is required', { reason: 'required' });
    }
    return context.change((data) => {
      const approval = data.approvals.find((item) => item.id === info.params.approvalId);
      if (!approval) return problem(404, 'not_found', 'No such request');
      if (approval.status !== 'pending') return problem(409, 'conflict', 'Already decided');
      approval.status = decision;
      approval.dueToday = false;
      approval.decidedById = context.session.user.id;
      if (reason) approval.reason = reason;
      record(data, context.session, 'approval', {
        en: `${decision} “${approval.title.en}”`,
        bn: `“${approval.title.bn}” ${decision === 'approved' ? 'অনুমোদন করেছেন' : 'প্রত্যাখ্যান করেছেন'}`,
      });
      return HttpResponse.json(approvalView(data, approval));
    });
  }),

  http.get(url('/notices'), async (info) => {
    const managed = new URL(info.request.url).searchParams.get('view') === 'managed';
    const context = await open(info, managed ? 'notices.publish' : 'notices.view');
    if (context instanceof Response) return context;
    const data = context.read();
    const items = data.notices
      .filter((notice) => managed || receives(context.session, notice, today()))
      .sort(newestFirst);
    return HttpResponse.json(
      paginate(
        context.empty ? [] : items.map((item) => noticeView(data, item, today())),
        info.request,
      ),
    );
  }),

  http.post(url('/notices'), async (info) => {
    const context = await open(info, 'notices.publish');
    if (context instanceof Response) return context;
    const draft = (await info.request.json()) as NoticeDraft;
    const fields = noticeProblems(draft);
    if (Object.keys(fields).length > 0) {
      return problem(422, 'validation_failed', 'The notice is not complete', fields);
    }
    return context.change((data) => {
      const [title, body] = [draft.title.trim(), draft.body.trim()];
      const scheduled = draft.publishOn > today();
      const notice = {
        id: nextId(data, 'ntc'),
        title: { en: title, bn: title },
        body: { en: body, bn: body },
        audience: draft.audience,
        publishedOn: draft.publishOn,
        important: draft.important,
        authorId: context.session.user.id,
      };
      data.notices.unshift(notice);
      // It reaches people through the notice, so it stays hidden until the notice's own date.
      data.notifications.unshift({
        id: nextId(data, 'ntf'),
        kind: 'notice',
        title: { en: `New notice: ${title}`, bn: `নতুন নোটিশ: ${title}` },
        at: scheduled ? `${draft.publishOn}T08:00:00+06:00` : clock.now,
        target: 'notices',
        to: { noticeId: notice.id },
      });
      record(data, context.session, 'notice', {
        en: `${scheduled ? 'scheduled' : 'published'} “${title}”`,
        bn: `“${title}” ${scheduled ? 'প্রকাশের সময় ঠিক করেছেন' : 'প্রকাশ করেছেন'}`,
      });
      return HttpResponse.json(noticeView(data, notice, today()), { status: 201 });
    });
  }),

  http.get(url('/notifications'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    return HttpResponse.json(
      context.empty ? [] : notificationsFor(context.read(), context.session, today()),
    );
  }),

  http.post(url('/notifications/read'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const { ids } = (await info.request.json()) as { ids?: unknown };
    if (!Array.isArray(ids) || ids.length === 0) {
      return problem(422, 'validation_failed', 'Name at least one notification', { ids: 'empty' });
    }
    return context.change((data) => {
      const { id: userId } = context.session.user;
      const own = new Set(notificationsFor(data, context.session, today()).map(({ id }) => id));
      // One answer for "not yours" and "does not exist", so IDs cannot be probed.
      if (!ids.every((id) => own.has(id))) return problem(404, 'not_found', 'No such notification');
      data.reads[userId] = [...new Set([...(data.reads[userId] ?? []), ...ids])];
      return new HttpResponse(null, { status: 204 });
    });
  }),
];

export const handlers = [...authHandlers, ...dashboardHandlers, ...recordHandlers];
