import { delay, http, HttpResponse } from 'msw';
import type {
  ApprovalDecision,
  ApprovalStatus,
  Audience,
  LoginRequest,
  NoticeDraft,
  PasswordReset,
  RecoveryRequest,
  Session,
} from '@/api/types';
import { demoCookies } from '@/config/demo';
import { can, reachesShift } from '@/platform/access/permissions';
import { isCalendarDay } from '@/shared/calendar-day';
import { clock, today } from './clock';
import { audit, record } from './data/audit';
import { plain } from './data/names';
import { accountsIn, inactiveIn, institutionIn } from './data/sessions';
import { changeDataset, readDataset } from './data/store';
import {
  activityView,
  approvalView,
  attendanceSource,
  newestFirst,
  noticeView,
  notificationsFor,
  receives,
  schoolDayView,
} from './data/views';
import { signInIdOf } from './fixtures/accounts';
import { demoPassword, demoRecoveryCode } from './fixtures/credentials';
import { attendanceReport, dashboardSummary } from './fixtures/school';
import { academicOverviewHandlers } from './handlers/academic-overview';
import { academicHandlers } from './handlers/academics';
import { admissionHandlers } from './handlers/admissions';
import { assetHandlers } from './handlers/assets';
import { attendanceHandlers } from './handlers/attendance';
import { curriculumHandlers } from './handlers/curriculum';
import { disciplineHandlers } from './handlers/discipline';
import { disciplineFamilyHandlers } from './handlers/discipline-family';
import { examMarksHandlers } from './handlers/exam-marks';
import { examPaperHandlers } from './handlers/exam-papers';
import { examResultHandlers } from './handlers/exam-results';
import { examRoomHandlers } from './handlers/exam-rooms';
import { examinationHandlers } from './handlers/examinations';
import { guardianRequestHandlers } from './handlers/guardian-requests';
import { hrAttendanceHandlers } from './handlers/hr-attendance';
import { hrExportHandlers } from './handlers/hr-exports';
import { hrPeopleHandlers } from './handlers/hr-people';
import { myStaffHandlers } from './handlers/my-staff';
import { aiHandlers } from './handlers/ai';
import { payrollHandlers } from './handlers/payroll';
import { guardianHandlers } from './handlers/guardians';
import { portalHandlers } from './handlers/portal';
import { institutionHandlers } from './handlers/institution';
import { financeBillingHandlers } from './handlers/finance-billing';
import { financeBooksHandlers } from './handlers/finance-books';
import { financeDecisionHandlers } from './handlers/finance-decisions';
import { financePaymentHandlers } from './handlers/finance-payments';
import { inventoryPayablesHandlers } from './handlers/inventory-payables';
import { inventoryPurchasingHandlers } from './handlers/inventory-purchasing';
import { inventoryStockHandlers } from './handlers/inventory-stock';
import { inventoryStoreHandlers } from './handlers/inventory-store';
import { ownRecordHandlers } from './handlers/own-records';
import { peopleHandlers } from './handlers/people';
import { planningHandlers } from './handlers/planning';
import { promotionHandlers } from './handlers/promotions';
import { publicAdmissionHandlers } from './handlers/public-admissions';
import { recordHandlers as importAndAuditHandlers } from './handlers/records';
import { scheduleHandlers } from './handlers/schedules';
import { studentHandlers } from './handlers/students';
import { teachingHandlers } from './handlers/teaching';
import { timetableSetupHandlers } from './handlers/timetable-setup';
import { timetableHandlers } from './handlers/timetables';
import { entitled, gated } from './platform/gate';
import { platformHandlers } from './platform/handlers';
import { nextId, open, paginate, problem, sessionOf, slugOf, url } from './http';
import { shapes } from './rules/record-shapes';
import { bodyOf } from './rules/shape';

/** A locked ID opens again after a while, or when the demo data is reset. */
const maxAttempts = 5;
const lockMs = 5 * 60 * 1000;

const authHandlers = [
  http.get(url('/institution'), ({ cookies }) => {
    const owner = cookies[demoCookies.data];
    return HttpResponse.json(entitled(owner, institutionIn(readDataset(owner, slugOf(cookies)))));
  }),

  http.get(url('/session'), ({ cookies }) => {
    const session = sessionOf(cookies);
    return session ? HttpResponse.json(session) : problem(401, 'session_expired', 'Sign in again');
  }),

  http.post(url('/auth/login'), async ({ request, cookies }) => {
    const { institutionalId, password } = await bodyOf<LoginRequest>(request, shapes.login);
    await delay(process.env.NODE_ENV === 'test' ? 0 : 700);
    if (cookies[demoCookies.network] === 'failing') {
      return problem(503, 'server_error', 'Simulated outage');
    }
    const id = institutionalId.trim().toUpperCase();
    const slug = slugOf(cookies);
    const owner = cookies[demoCookies.data];
    const saved = readDataset(owner, slug);
    const accounts = accountsIn(saved, today());
    const failed = saved.failedLogins[id];
    const count = failed && Date.now() - failed.at < lockMs ? failed.count : 0;
    if (count >= maxAttempts) return problem(423, 'account_locked', 'Too many attempts');
    const matches = (item: Session) => signInIdOf(item) === id;
    if (password !== demoPassword || ![...accounts, ...inactiveIn(saved, today())].some(matches)) {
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
    const found = accounts.find(matches);
    const account = found && gated(owner, slug, found);
    return account?.membership || account?.platform
      ? HttpResponse.json(account)
      : problem(403, 'forbidden', 'This membership is not active');
  }),

  http.post(url('/auth/logout'), () => new HttpResponse(null, { status: 204 })),

  http.post(url('/auth/recovery-requests'), async ({ request }) => {
    await bodyOf<RecoveryRequest>(request, shapes.recovery);
    await delay(process.env.NODE_ENV === 'test' ? 0 : 600);
    return HttpResponse.json({ reference: 'rcv_demo', expiresInMinutes: 10 }, { status: 202 });
  }),

  http.post(url('/auth/password-resets'), async ({ request }) => {
    const body = await bodyOf<PasswordReset>(request, shapes.passwordReset);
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
    const shift = new URL(info.request.url).searchParams.get('shift') ?? 'all';
    const reaches = (id: string) => reachesShift(context.session, 'attendance.view', id);
    if (!reaches(shift)) {
      return problem(403, 'forbidden', `attendance.view does not reach shift "${shift}"`);
    }
    const report = attendanceReport(
      context.slug,
      // The sample figures are kept per school, under the short ID.
      shift.replace(`${context.slug}_`, ''),
      attendanceSource(context.read(), today(), reaches),
    );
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
];

const audiences: readonly Audience[] = ['everyone', 'students', 'guardians', 'staff'];

function noticeProblems(draft: NoticeDraft): Record<string, string> {
  const fields: Record<string, string> = {};
  const title = draft.title?.trim() ?? '';
  const body = draft.body?.trim() ?? '';
  if (!title || title.length > 90) fields.title = 'length';
  if (!body || body.length > 4000) fields.body = 'length';
  if (!audiences.includes(draft.audience)) fields.audience = 'unknown';
  if (!isCalendarDay(draft.publishOn)) fields.publishOn = 'invalid';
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
    const { decision, reason } = await bodyOf<ApprovalDecision>(info.request, shapes.approval);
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
      audit(data, context.session, {
        action: 'decided',
        resource: 'approval',
        resourceId: approval.id,
        resourceName: approval.title,
        changes: [{ field: 'status', before: plain('pending'), after: plain(decision) }],
        reason,
      });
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
    const draft = await bodyOf<NoticeDraft>(info.request, shapes.notice);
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
      audit(data, context.session, {
        action: 'published',
        resource: 'notice',
        resourceId: notice.id,
        resourceName: notice.title,
        changes: [{ field: 'publishOn', before: null, after: plain(draft.publishOn) }],
      });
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
    const { ids } = await bodyOf<{ ids: string[] }>(info.request, shapes.read);
    if (ids.length === 0) {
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

export const handlers = [
  ...authHandlers,
  ...dashboardHandlers,
  ...recordHandlers,
  ...institutionHandlers,
  ...academicHandlers,
  ...peopleHandlers,
  ...importAndAuditHandlers,
  ...publicAdmissionHandlers,
  ...admissionHandlers,
  ...studentHandlers,
  ...guardianHandlers,
  ...promotionHandlers,
  ...ownRecordHandlers,
  ...academicOverviewHandlers,
  ...timetableSetupHandlers,
  ...timetableHandlers,
  ...scheduleHandlers,
  ...attendanceHandlers,
  ...teachingHandlers,
  ...curriculumHandlers,
  ...planningHandlers,
  ...disciplineHandlers,
  ...disciplineFamilyHandlers,
  ...examinationHandlers,
  ...examMarksHandlers,
  ...examResultHandlers,
  ...examRoomHandlers,
  ...examPaperHandlers,
  ...financeBillingHandlers,
  ...financePaymentHandlers,
  ...financeDecisionHandlers,
  ...financeBooksHandlers,
  ...inventoryStockHandlers,
  ...inventoryPurchasingHandlers,
  ...inventoryPayablesHandlers,
  ...inventoryStoreHandlers,
  ...portalHandlers,
  ...guardianRequestHandlers,
  ...hrPeopleHandlers,
  ...hrAttendanceHandlers,
  ...hrExportHandlers,
  ...payrollHandlers,
  ...myStaffHandlers,
  ...assetHandlers,
  ...aiHandlers,
  ...platformHandlers,
];
