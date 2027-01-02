import { http, HttpResponse } from 'msw';
import type {
  CommunicationDeliveryPage,
  CommunicationNoticeChange,
  CommunicationNoticeCreation,
  CommunicationOptions,
  CommunicationPreferences,
  CommunicationRetry,
  CommunicationRetryResult,
  CommunicationStepInput,
  CommunicationTarget,
  RoleId,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { scopeKindsOf } from '@/platform/access/scopes';
import { familyRoles, roleTemplates } from '../access';
import { clock, today } from '../clock';
import { audit } from '../data/audit';
import {
  announce,
  channels,
  choiceOf,
  communicationView,
  draftsEverywhere,
  draftsForClass,
  draftsForSection,
  groupOf,
  hubOf,
  mayAddress,
  mayOf,
  moveTo,
  publishes,
  reachOf,
  releaseProblem,
  seesNotice,
  stageOf,
} from '../data/communications/notices';
import {
  deliveryView,
  isSomethingDue,
  mayRetry,
  seesDelivery,
  sendDue,
  tryAgain,
} from '../data/communications/deliveries';
import { sectionRef } from '../data/schedule';
import type { Dataset, NoticeRecord } from '../data/types';
import { filtersOf } from '../filters';
import { noticeTemplates } from '../fixtures/communications';
import {
  fieldsProblem,
  missing,
  nextId,
  open,
  outOfScope,
  paginate,
  problem,
  queryOf,
  reasonNeeded,
  stale,
  url,
  type Context,
} from '../http';
import * as shape from '../rules/shape';
import { bodyForPrint, printOf, sentBefore } from '../sent-requests';
import { conflict, refused } from './exam-commands';
import { change, creation } from './finance-commands';

const audiences = ['everyone', 'students', 'guardians', 'staff'] as const;
const stages = ['draft', 'in_review', 'scheduled', 'published', 'archived'] as const;
const staffRoles = (Object.keys(roleTemplates) as RoleId[]).filter(
  (role) => !(familyRoles as readonly RoleId[]).includes(role),
);

/** The permission may cover one part of the school, so its place is checked with every record. */
const drafter = ({ session }: Context) =>
  can(session, 'notices.draft') ? null : problem(403, 'forbidden', 'Requires notices.draft');

const ids = (most: number) => shape.list(shape.id, { most, tooMany: 'too_many', unique: true });
const target = {
  audience: shape.oneOf(audiences),
  classIds: ids(60),
  sectionIds: ids(200),
  roles: shape.list(shape.oneOf(staffRoles), { most: 30, tooMany: 'too_many', unique: true }),
  channels: shape.list(shape.oneOf(channels), { most: 3, tooMany: 'too_many', unique: true }),
};
const notice = {
  ...target,
  title: shape.bothWords(90),
  body: shape.bothWords(4000),
  publishOn: shape.day,
  important: shape.flag,
  templateId: shape.nullable(shape.oneOf(noticeTemplates.map(({ id }) => id))),
};

/** What a choice of people says wrong, or that it goes beyond what this person looks after. */
function targetProblem(data: Dataset, { session }: Context, body: CommunicationTarget) {
  const fields: Record<string, string> = {};
  const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
  const known = (rows: readonly { id: string; status: string }[], wanted: readonly string[]) =>
    wanted.every((id) => rows.some((row) => row.id === id && row.status === 'active'));
  if (!known(data.classes, body.classIds)) fields.classIds = 'unknown';
  const running = data.sections.filter((row) => years.has(row.yearId));
  if (!known(running, body.sectionIds)) fields.sectionIds = 'unknown';
  if (body.roles.length > 0 && body.audience !== 'staff') fields.roles = 'only_staff';
  if (Object.keys(fields).length > 0) return fieldsProblem(fields);
  return mayAddress(data, session, body) ? null : outOfScope();
}

type Words = Omit<CommunicationNoticeCreation, 'submissionKey'>;

function wordsProblem(body: Words) {
  const fields: Record<string, string> = {};
  for (const field of ['title', 'body'] as const) {
    if (!body[field].en.trim() && !body[field].bn.trim()) fields[field] = 'required';
  }
  if (body.publishOn < today()) fields.publishOn = 'past';
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

const wordsOf = ({ title, body, publishOn, important, audience }: Words) => ({
  audience,
  title: { en: title.en.trim(), bn: title.bn.trim() },
  body: { en: body.en.trim(), bn: body.bn.trim() },
  publishedOn: publishOn,
  important,
});
const hubFrom = ({ classIds, sectionIds, roles, channels: chosen, templateId }: Words) => ({
  classIds,
  sectionIds,
  roles,
  channels: chosen,
  templateId,
});

const find = (data: Dataset, { session }: Context, id: string | undefined) =>
  data.notices.find((row) => row.id === id && seesNotice(session, row));

const view = ({ context, data, row }: { context: Context; data: Dataset; row: NoticeRecord }) =>
  communicationView(data, context.session, row);

const need = {
  submit: 'submit',
  approve: 'decide',
  return: 'decide',
  publish: 'publish',
  archive: 'archive',
} as const;

/** Reads for people who work with notices. What is due is sent first, and only then. */
const hubRead = (
  path: string,
  answer: (context: Context, data: Dataset, info: { request: Request; id: string }) => object,
) =>
  http.get(url(path), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const no = drafter(context);
    if (no) return no;
    if (isSomethingDue(context.read())) context.change(sendDue);
    const result = answer(context, context.read(), {
      request: info.request,
      id: String(info.params.noticeId ?? ''),
    });
    return result instanceof Response ? result : HttpResponse.json(result);
  });

const holds = (words: readonly string[], q: string | null) => {
  const wanted = q?.trim().toLowerCase();
  return !wanted || words.some((word) => word.toLowerCase().includes(wanted));
};

export const communicationHandlers = [
  hubRead('/communications/options', ({ session }, data): CommunicationOptions => {
    const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
    const whole = draftsEverywhere(session);
    return {
      today: today(),
      whole,
      publishes: publishes(session),
      classes: data.classes
        .filter((row) => row.status === 'active')
        .map(({ id, name }) => ({
          id,
          name,
          whole: whole || draftsForClass(data, session, id),
          sections: data.sections
            .filter(
              (row) =>
                row.classId === id &&
                row.status === 'active' &&
                years.has(row.yearId) &&
                draftsForSection(data, session, row.id),
            )
            .map((row) => sectionRef(data, row.id)),
        }))
        .filter((row) => row.sections.length > 0),
      // A role without a class is no answer for somebody who looks after one part of the school.
      roles: staffRoles.filter((role) =>
        whole ? true : scopeKindsOf(role).some((kind) => kind === 'sections' || kind === 'subject'),
      ),
      templates: [...noticeTemplates],
    };
  }),

  hubRead('/communications/notices', (context, data, { request }) => {
    const wrong = filtersOf(request, { stage: stages, audience: audiences }, []);
    if (wrong) return wrong;
    const query = queryOf(request);
    const rows = data.notices
      .filter(
        (row) =>
          seesNotice(context.session, row) &&
          (!query.get('stage') || stageOf(row) === query.get('stage')) &&
          (!query.get('audience') || row.audience === query.get('audience')) &&
          holds([row.title.en, row.title.bn, row.body.en, row.body.bn], query.get('q')),
      )
      .sort(
        (a, b) =>
          Date.parse(hubOf(b).changedAt) - Date.parse(hubOf(a).changedAt) ||
          b.id.localeCompare(a.id),
      );
    const { items, pageInfo } = paginate(context.empty ? [] : rows, request);
    // Counting recipients takes time, so it is done for the rows of this page alone.
    return { pageInfo, items: items.map((row) => view({ context, data, row })) };
  }),

  hubRead('/communications/notices/:noticeId', (context, data, { id }) => {
    const row = find(data, context, id);
    return row ? view({ context, data, row }) : missing();
  }),

  creation<CommunicationNoticeCreation, NoticeRecord>({
    path: '/communications/notices',
    permission: null,
    allowed: drafter,
    shape: { ...notice, submissionKey: shape.submissionKey },
    create: ({ context, data, body }) => {
      const wrong = wordsProblem(body) ?? targetProblem(data, context, body);
      if (wrong) return wrong;
      const byId = context.session.user.id;
      const row: NoticeRecord = {
        id: nextId(data, 'ntc'),
        ...wordsOf(body),
        authorId: byId,
        hub: {
          version: 1,
          stage: 'draft',
          ...hubFrom(body),
          changedAt: clock.now,
          history: [{ at: clock.now, byId, step: 'draft', note: '' }],
        },
      };
      data.notices.unshift(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'notice',
        resourceId: row.id,
        resourceName: titleFor(row),
      });
      return row;
    },
    find: (data, context, id) => find(data, context, id),
    view,
  }),

  change<CommunicationNoticeChange, NoticeRecord>({
    path: '/communications/notices/:noticeId',
    method: 'put',
    permission: null,
    allowed: drafter,
    shape: { ...notice, version: shape.version },
    find: (data, context, { noticeId }) => find(data, context, noticeId),
    versionOf: (row) => hubOf(row).version,
    refusal: ({ data, context, row, body }) =>
      mayOf(data, context.session, row).edit
        ? (wordsProblem(body) ?? targetProblem(data, context, body))
        : conflict('notice', 'not_a_draft'),
    run: ({ data, context, row, body }) => {
      moveTo(row, context.session, 'change', 'draft');
      Object.assign(row, wordsOf(body));
      Object.assign(row.hub!, hubFrom(body));
      audit(data, context.session, {
        action: 'updated',
        resource: 'notice',
        resourceId: row.id,
        resourceName: titleFor(row),
      });
    },
    view,
  }),

  change<CommunicationStepInput, NoticeRecord>({
    path: '/communications/notices/:noticeId/steps',
    permission: null,
    allowed: drafter,
    shape: {
      version: shape.version,
      submissionKey: shape.submissionKey,
      step: shape.oneOf(Object.keys(need)),
      note: shape.words(500),
    },
    find: (data, context, { noticeId }) => find(data, context, noticeId),
    versionOf: (row) => hubOf(row).version,
    refusal: ({ data, context, row, body }) => {
      const { step } = body;
      const { session } = context;
      const may = mayOf(data, session, row);
      if (!may[need[step]]) {
        if ((step === 'approve' || step === 'return') && publishes(session)) {
          const waiting = hubOf(row).stage === 'in_review';
          return conflict('notice', waiting ? 'own_request' : 'not_in_review');
        }
        // The stage is no secret to whoever sees the notice, but the right to move it is missing.
        const rights =
          step === 'submit' ? mayAddress(data, session, groupOf(row)) : publishes(session);
        return rights ? conflict('notice', 'not_possible_now') : outOfScope();
      }
      if (step === 'return' && !body.note.trim()) return reasonNeeded();
      if (step === 'archive' || step === 'return') return null;
      const problems = releaseProblem(data, row);
      return problems && refused({ fields: problems });
    },
    run: ({ data, context, row, body }) => {
      const { session } = context;
      const { step, note } = body;
      if (step === 'approve' || step === 'publish') {
        moveTo(row, session, step, 'released', note);
        // A day that passed while the notice waited cannot be kept any more.
        if (row.publishedOn < today()) row.publishedOn = today();
        announce(data, session, row, nextId);
        sendDue(data);
        return;
      }
      const stage = { submit: 'in_review', return: 'draft', archive: 'archived' } as const;
      moveTo(row, session, step, stage[step], note);
      audit(data, session, {
        action: ({ submit: 'submitted', return: 'rejected', archive: 'archived' } as const)[step],
        resource: 'notice',
        resourceId: row.id,
        resourceName: titleFor(row),
        ...(note.trim() ? { reason: note } : {}),
      });
      if (step === 'archive') return;
      data.notifications.unshift({
        id: nextId(data, 'ntf'),
        kind: 'notice',
        at: clock.now,
        ...(step === 'submit'
          ? {
              title: {
                en: `A notice waits for approval: ${row.title.en}`,
                bn: `একটি নোটিশ অনুমোদনের অপেক্ষায়: ${row.title.bn}`,
              },
              target: 'approval_centre' as const,
              to: { permission: 'notices.publish' as const },
            }
          : {
              title: {
                en: `Your notice was returned: ${row.title.en}`,
                bn: `আপনার নোটিশ ফেরত এসেছে: ${row.title.bn}`,
              },
              target: 'communications' as const,
              to: { userId: row.authorId },
            }),
      });
    },
    view,
  }),

  http.post(url('/communications/reach'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const no = drafter(context);
    if (no) return no;
    const body = await shape.bodyAs<CommunicationTarget>(info.request, target);
    if (body instanceof Response) return body;
    const data = context.read();
    return targetProblem(data, context, body) ?? HttpResponse.json(reachOf(data, body));
  }),

  hubRead('/communications/deliveries', (context, data, { request }) => {
    const wrong = filtersOf(
      request,
      {
        status: ['delivered', 'failed', 'off', 'stopped'],
        channel: channels,
        source: ['notice', 'guardian_report'],
      },
      [],
    );
    if (wrong) return wrong;
    const query = queryOf(request);
    const is = (key: string, value: string) => !query.get(key) || query.get(key) === value;
    const rows = (context.empty ? [] : data.deliveries)
      .filter(
        (row) =>
          is('channel', row.channel) &&
          is('source', row.source) &&
          is('sourceId', row.sourceId) &&
          seesDelivery(data, context.session, row),
      )
      .map((row) => deliveryView(data, row))
      .filter(({ title, recipient }) =>
        holds([title.en, title.bn, recipient.en, recipient.bn], query.get('q')),
      );
    const totals = { delivered: 0, failed: 0, off: 0, stopped: 0 };
    for (const row of rows) totals[row.status] += 1;
    const shown = rows
      .filter((row) => is('status', row.status))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id));
    return { ...paginate(shown, request), totals } satisfies CommunicationDeliveryPage;
  }),

  http.post(url('/communications/deliveries/retry'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const no = drafter(context);
    if (no) return no;
    const print = printOf(info.request, await bodyForPrint(info.request));
    const body = await shape.bodyAs<CommunicationRetry>(info.request, {
      submissionKey: shape.submissionKey,
      deliveryIds: ids(100),
    });
    if (body instanceof Response) return body;
    if (body.deliveryIds.length === 0) return fieldsProblem({ deliveryIds: 'required' });
    return context.change((data) => {
      const { session } = context;
      const before = sentBefore(data.financeRequests, session, body.submissionKey, print);
      if (before instanceof Response) return before;
      // The first answer is kept with the request, so a repeated one tells the same.
      if (before) return HttpResponse.json(JSON.parse(before) as CommunicationRetryResult);
      const rows = body.deliveryIds.map((id) =>
        data.deliveries.find((row) => row.id === id && seesDelivery(data, session, row)),
      );
      if (!rows.every((row) => row !== undefined)) return missing();
      if (!rows.every(mayRetry)) return conflict('deliveryIds', 'not_failed');
      const result: CommunicationRetryResult = { delivered: 0, failed: 0, stopped: 0 };
      for (const row of rows) result[tryAgain(data, row)] += 1;
      data.financeRequests.push({
        key: body.submissionKey,
        byId: session.user.id,
        print,
        recordId: JSON.stringify(result),
      });
      return HttpResponse.json(result);
    });
  }),

  http.get(url('/me/communication-preferences'), async (info) => {
    const context = await open(info, 'notices.view');
    if (context instanceof Response) return context;
    return HttpResponse.json(choiceOf(context.read(), context.session.user.id));
  }),

  change<CommunicationPreferences, { userId: string }>({
    path: '/me/communication-preferences',
    method: 'put',
    permission: 'notices.view',
    shape: {
      version: shape.version,
      sms: shape.flag,
      email: shape.flag,
      push: shape.flag,
    },
    // Always the own choice. There is no address for somebody else's.
    find: (_, { session }) => ({ userId: session.user.id }),
    refusal: ({ data, body, row }) =>
      body.version === choiceOf(data, row.userId).version ? null : stale(),
    run: ({ data, body, row }) => {
      const { sms, email, push } = body;
      data.channelChoices[row.userId] = { version: body.version + 1, sms, email, push };
    },
    view: ({ data, row }) => choiceOf(data, row.userId),
  }),
];

/** A draft may still miss one language. The history then shows the other one. */
const titleFor = ({ title }: NoticeRecord) => ({
  en: title.en || title.bn,
  bn: title.bn || title.en,
});
