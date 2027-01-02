// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type {
  PlatformInvoice,
  PlatformOverview,
  PlatformSubscriptionDetail,
  PlatformTenantDetail,
  PlatformTenantInput,
  Session,
} from '@/api/types';
import { clock } from '@/mocks/clock';
import { readDataset } from '@/mocks/data/store';
import { demoPassword } from '@/mocks/fixtures/credentials';
import { answer } from '@/mocks/server';
import { expectProblem, expectToMatch } from './contract-check';
import { call, put, read, send, setUpMockApi, testBrowser } from './mock-api';

setUpMockApi();

const head = { account: 'usr_platform' };
const onboarding = { account: 'usr_platform_onboarding' };
const billing = { account: 'usr_platform_billing' };
const support = { account: 'usr_platform_support' };
const reviewer = { account: 'usr_platform_review' };
const schoolAdmin = { account: 'usr_farhana' };

let count = 0;
const key = () => `test-key-${(count += 1)}`;

/** Through the server, which also answers addresses that do not exist. */
const raw = (path: string, method = 'GET') =>
  answer(
    new Request(`http://localhost/api/v1${path}`, {
      method,
      headers: {
        cookie: `zs_demo_tenant=rajarbag; zs_demo_account=usr_platform; zs_demo_data=${testBrowser}`,
      },
    }),
  );

const tenant = (id: string): Promise<PlatformTenantDetail> => read(`/platform/tenants/${id}`, head);
const subscription = (id: string): Promise<PlatformSubscriptionDetail> =>
  read(`/platform/subscriptions/${id}`, head);

async function refused(response: Response, status: number, fields?: Record<string, string>) {
  const body = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  expectProblem(body);
  if (fields) expect(body.fields).toEqual(fields);
}

/** Two people, because one alone can change no state. */
async function move(id: string, to: string) {
  const { version } = (await tenant(id)).tenant;
  const asked = await send(
    `/platform/tenants/${id}/lifecycle-requests`,
    { version, submissionKey: key(), to, reason: 'Agreed with the board' },
    head,
  );
  const request = await asked.json();
  expect(asked.status, JSON.stringify(request)).toBe(201);
  const decided = await send(
    `/platform/lifecycle-requests/${request.id}/decision`,
    { version: request.version, submissionKey: key(), decision: 'approved', note: '' },
    reviewer,
  );
  expect(decided.status).toBe(200);
}

const reads = [
  ['/platform/overview', '/platform/overview'],
  ['/platform/options', '/platform/options'],
  ['/platform/tenants', '/platform/tenants'],
  ['/platform/tenants/{tenantId}', '/platform/tenants/inst_padma'],
  ['/platform/lifecycle-requests', '/platform/lifecycle-requests'],
  ['/platform/data-requests', '/platform/data-requests'],
  ['/platform/plans', '/platform/plans'],
  ['/platform/subscriptions', '/platform/subscriptions'],
  ['/platform/subscriptions/{subscriptionId}', '/platform/subscriptions/sub_jamuna'],
  ['/platform/invoices', '/platform/invoices'],
  ['/platform/invoices/{invoiceId}', '/platform/invoices/pinv_jamuna_12'],
  ['/platform/tickets', '/platform/tickets'],
  ['/platform/tickets/{ticketId}', '/platform/tickets/tkt_1047'],
  ['/platform/health', '/platform/health'],
  ['/platform/operators', '/platform/operators'],
  ['/platform/audit', '/platform/audit'],
] as const;

describe('the door of the platform', () => {
  it.each(reads)('answers %s as the contract says', async (path, address) => {
    const response = await call(address, head);
    expect(response.status).toBe(200);
    expectToMatch(await response.json(), path, 'get', 200);
  });

  it.each(reads)('stays shut for a school and for visitors: %s', async (_, address) => {
    for (const account of ['usr_farhana', 'usr_lutfor', 'usr_nasrin']) {
      await refused(await call(address, { account }), 403);
    }
    await refused(await call(address), 401);
  });

  it('opens no record of a school for an operator, whatever they hold', async () => {
    const contract = readFileSync('../contracts/openapi.yaml', 'utf8');
    const addresses = [...contract.matchAll(/^ {2}(\/[a-z][\w/{}-]*):$/gm)].map(
      ([, path]) => path!,
    );
    const open = new Set<string>();
    for (const path of addresses) {
      if (/^\/(platform|auth|public|institution$|session$)/.test(path)) continue;
      const response = await raw(path.replace(/\{\w+\}/g, 'x'));
      if (response.ok) open.add(path);
      // 404 and 405 stand for an address that only takes changes.
      else expect([403, 404, 405], path).toContain(response.status);
    }
    expect([...open]).toEqual([]);
  }, 60_000);

  it('names nobody of a school anywhere', async () => {
    const people = Object.values(readDataset(testBrowser, 'rajarbag').people).map(
      (person) => person.name.en,
    );
    const everything = (
      await Promise.all(reads.map(async ([, address]) => (await call(address, head)).text()))
    ).join();
    expect(people.length).toBeGreaterThan(50);
    expect(people.filter((name) => everything.includes(`"${name}"`))).toEqual([]);
  });

  it('asks for the one permission that belongs to each part', async () => {
    await refused(await call('/platform/subscriptions', onboarding), 403);
    await refused(await call('/platform/invoices', support), 403);
    await refused(await call('/platform/tickets', billing), 403);
    await refused(await call('/platform/operators', billing), 403);
    await refused(await call('/platform/audit', onboarding), 403);
    await refused(await send('/platform/plans', { submissionKey: key() }, reviewer), 403);
  });

  it('shows nobody a figure that belongs to a part they cannot open', async () => {
    const seen: PlatformOverview = await read('/platform/overview', onboarding);
    expect([seen.revenue, seen.subscriptions, seen.health]).toEqual([null, null, null]);
    expect(seen.tickets).not.toBeNull();
    const { items } = await read('/platform/tenants', onboarding);
    expect(items[0].subscriptionStatus).toBeNull();
    await refused(await call('/platform/tenants?subscription=past_due', onboarding), 422);
  });

  it('keeps an operator to their institutions', async () => {
    const { items } = await read('/platform/tenants', support);
    expect(items.map((item: { id: string }) => item.id).sort()).toEqual([
      'inst_meghna',
      'inst_shapla',
      'inst_surma',
    ]);
    await refused(await call('/platform/tenants/inst_padma', support), 404);
    await refused(await call('/platform/tickets/tkt_1048', support), 404);
    const tickets = await read('/platform/tickets', support);
    expect(tickets.pageInfo.total).toBe(3);
    const overview: PlatformOverview = await read('/platform/overview', support);
    expect(overview.tenants.total).toBe(3);
  });

  it('refuses an old screen and a filter nobody offers', async () => {
    await refused(
      await call('/platform/tenants', {
        ...head,
        headers: { 'X-Expected-Context': 'inst_rajarbag/usr_farhana' },
      }),
      409,
    );
    await refused(await call('/platform/tenants?state=deleted', head), 422, { state: 'malformed' });
  });

  it('has no way to delete anything', () => {
    const contract = readFileSync('../contracts/openapi.yaml', 'utf8');
    const part = contract.slice(
      contract.indexOf('\n  /platform/overview:'),
      contract.indexOf('\n  /auth/recovery-requests:'),
    );
    expect(part).toContain('/platform/audit');
    expect(part).not.toMatch(/^ {4}delete:/m);
  });
});

const school = (): PlatformTenantInput => ({
  submissionKey: key(),
  slug: 'kushiyara',
  name: { en: 'Kushiyara Academy', bn: 'কুশিয়ারা একাডেমি' },
  shortName: { en: 'Kushiyara', bn: 'কুশিয়ারা' },
  address: { en: 'Fictional school, Sylhet', bn: 'কাল্পনিক স্কুল, সিলেট' },
  campus: { en: 'Main campus', bn: 'প্রধান ক্যাম্পাস' },
  theme: { primary: '#1F5FA8', signature: '#12304F', secondary: '#2F7FC4', sun: '#E8A33D' },
  defaultLanguage: 'bn',
  timeZone: 'Asia/Dhaka',
  modules: ['admin', 'teacher'],
  planId: 'plan_standard',
  currency: 'BDT',
  interval: 'monthly',
  administrator: {
    name: { en: 'First Admin', bn: 'প্রথম প্রশাসক' },
    email: 'admin@kushiyara.example',
  },
});

describe('onboarding', () => {
  it('sets up a trial with its subscription and invitation, once', async () => {
    const body = school();
    const first = await send('/platform/tenants', body, onboarding);
    const made: PlatformTenantDetail = await first.json();
    expect(first.status, JSON.stringify(made)).toBe(201);
    expectToMatch(made, '/platform/tenants', 'post', 201);
    expect(made.tenant).toMatchObject({
      state: 'trial',
      activeStudents: 0,
      trialEndsOn: '2026-12-17',
    });
    expect(made.invitation).toMatchObject({ status: 'sent', email: 'admin@kushiyara.example' });
    expect(made.modules).toEqual(['admin', 'teacher']);
    const again = await send('/platform/tenants', body, onboarding);
    expect((await again.json()).tenant.id).toBe(made.tenant.id);
    expect((await read('/platform/tenants', head)).pageInfo.total).toBe(13);
    await refused(
      await send('/platform/tenants', { ...body, slug: 'kushiyara-2' }, onboarding),
      409,
    );
    const paid = await subscription(made.tenant.subscriptionId);
    expect(paid.subscription.status).toBe('trialing');
    expect(paid.invoices).toEqual([]);
    const audit = await read('/platform/audit?resource=tenant', head);
    expect(audit.items[0]).toMatchObject({ action: 'created', resourceId: made.tenant.id });
  });

  it.each([
    ['a name of the address that is taken', { slug: 'padma' }, 409, { slug: 'duplicate' }],
    ['an address with other letters', { slug: 'Pad ma' }, 422, { slug: 'malformed' }],
    ['a plan that is no longer offered', { planId: 'plan_pilot' }, 422, { planId: 'unknown' }],
    [
      'a price the plan does not have',
      { planId: 'plan_essential', currency: 'USD' },
      422,
      { planId: 'no_price' },
    ],
    [
      'a module outside the plan',
      { modules: ['admin', 'inventory'] },
      422,
      { modules: 'not_in_plan' },
    ],
    ['nobody to run the school', { modules: ['teacher'] }, 422, { modules: 'admin_needed' }],
    [
      'colours nobody can read',
      { theme: { primary: '#FFEE00', signature: '#12304F', secondary: '#2F7FC4', sun: '#E8A33D' } },
      422,
      { 'theme.primary': 'contrast' },
    ],
  ])('refuses %s', async (_, change, status, fields) => {
    await refused(
      await send('/platform/tenants', { ...school(), ...change }, onboarding),
      status,
      fields as Record<string, string>,
    );
    expect((await read('/platform/tenants', head)).pageInfo.total).toBe(12);
  });

  it('is not for billing or support', async () => {
    for (const caller of [billing, support, reviewer, schoolAdmin]) {
      await refused(await send('/platform/tenants', school(), caller), 403);
    }
  });
});

describe('the states of an institution', () => {
  it('change only when a second person agrees', async () => {
    const { version } = (await tenant('inst_surma')).tenant;
    const body = { version, submissionKey: key(), to: 'suspended', reason: 'Asked by the school' };
    const asked = await (
      await send('/platform/tenants/inst_surma/lifecycle-requests', body, head)
    ).json();
    expect(asked).toMatchObject({ status: 'pending', mayDecide: false });
    expect((await tenant('inst_surma')).tenant).toMatchObject({
      state: 'active',
      pendingState: 'suspended',
    });
    await refused(
      await send(
        '/platform/tenants/inst_surma/lifecycle-requests',
        { ...body, submissionKey: key() },
        head,
      ),
      409,
      { to: 'waiting' },
    );
    const address = `/platform/lifecycle-requests/${asked.id}/decision`;
    const yes = { version: 1, submissionKey: key(), decision: 'approved', note: '' };
    await refused(await send(address, yes, head), 409, { decision: 'own_request' });
    await refused(await send(address, yes, onboarding), 403);
    await refused(await send(address, { ...yes, decision: 'rejected' }, reviewer), 422, {
      note: 'required',
    });
    expect((await send(address, yes, reviewer)).status).toBe(200);
    const after = await tenant('inst_surma');
    expect(after.tenant.state).toBe('suspended');
    expect(after.history.slice(0, 2).map((item) => item.action)).toEqual(['approved', 'requested']);
    await refused(await send(address, { ...yes, submissionKey: key() }, reviewer), 409);
  });

  it('never jump from active to the archive', async () => {
    const { version } = (await tenant('inst_padma')).tenant;
    await refused(
      await send(
        '/platform/tenants/inst_padma/lifecycle-requests',
        { version, submissionKey: key(), to: 'archived', reason: 'x' },
        head,
      ),
      409,
      { to: 'not_possible' },
    );
  });

  it('start the subscription and its first invoice after a trial', async () => {
    await send(
      '/platform/lifecycle-requests/plr_2/decision',
      { version: 1, submissionKey: key(), decision: 'approved', note: '' },
      reviewer,
    );
    const { subscription: now, invoices } = await subscription('sub_titas');
    expect(now).toMatchObject({
      status: 'active',
      startedOn: '2026-11-17',
      renewsOn: '2026-12-17',
    });
    // Fewer students than the plan charges at least.
    expect(now.billedStudents).toBe(300);
    expect(invoices).toHaveLength(1);
    expect(invoices[0]).toMatchObject({ totalMinor: 300 * 4_500, status: 'open' });
  });

  it('close a school for its people and open it again with every record', async () => {
    const teacher = { account: 'usr_farhana', tenant: 'shapla' };
    const login = () =>
      send('/auth/login', { institutionalId: id, password: demoPassword }, { tenant: 'shapla' });
    const data = readDataset(testBrowser, 'shapla');
    const member = data.members.find((item) => item.status === 'active')!;
    const id = member.institutionalId;
    const caller = { ...teacher, account: member.userId };
    const before = await (await call('/session', caller)).json();
    expect(before.membership).not.toBeNull();
    await move('inst_shapla', 'suspended');
    const closed: Session = await (await call('/session', caller)).json();
    expect(closed.membership).toBeNull();
    expect(closed.accessVersion).not.toBe(before.accessVersion);
    await refused(await call('/notices', caller), 403);
    await refused(await login(), 403);
    await refused(await call('/public/admissions', { tenant: 'shapla' }), 403);
    // The other schools notice nothing.
    expect((await call('/notices', schoolAdmin)).status).toBe(200);
    await move('inst_shapla', 'active');
    expect(await (await call('/session', caller)).json()).toEqual(before);
    expect((await login()).status).toBe(200);
  });

  it('bill nothing new when a school opens again within its paid period', async () => {
    const before = (await subscription('sub_shapla')).invoices.length;
    await move('inst_shapla', 'suspended');
    await move('inst_shapla', 'active');
    expect((await subscription('sub_shapla')).invoices).toHaveLength(before);
    const late = (await subscription('sub_teesta')).invoices.length;
    clock.now = '2026-11-25T10:00:00+06:00';
    await move('inst_teesta', 'active');
    const after = await subscription('sub_teesta');
    expect(after.invoices).toHaveLength(late + 1);
    expect(after.subscription).toMatchObject({ periodStart: '2026-11-25', status: 'past_due' });
  });
});

describe('the setup of an institution', () => {
  const settings = async (id: string, change: object) => {
    const { tenant: now, configuration } = await tenant(id);
    const { defaultLanguage, timeZone, theme, domain, whiteLabel } = configuration;
    return put(
      `/platform/tenants/${id}/configuration`,
      {
        version: now.version,
        submissionKey: key(),
        reason: 'Asked by the school',
        ...{ defaultLanguage, timeZone, theme, domain, whiteLabel },
        ...change,
      },
      head,
    );
  };

  it('leaves the colours and the language of a running school to the school', async () => {
    await refused(await settings('inst_shapla', { defaultLanguage: 'bn' }), 409, {
      theme: 'owned_by_school',
    });
    const response = await settings('inst_shapla', {
      domain: 'my.shapla.example',
      whiteLabel: true,
    });
    expect(response.status).toBe(200);
    expect((await response.json()).configuration).toMatchObject({ whiteLabel: true });
  });

  it('changes the look of a school without a site, and refuses an address twice', async () => {
    const theme = {
      primary: '#7A3E12',
      signature: '#3D1F0A',
      secondary: '#A65A22',
      sun: '#E3B04B',
    };
    const response = await settings('inst_padma', { theme, defaultLanguage: 'bn' });
    expect((await response.json()).configuration).toMatchObject({ theme, defaultLanguage: 'bn' });
    await refused(await settings('inst_padma', { domain: 'jamuna.example' }), 409, {
      domain: 'duplicate',
    });
    await refused(await settings('inst_padma', { domain: 'http://x' }), 422, {
      domain: 'malformed',
    });
  });

  it('takes a module away from the school at once, and only within the plan', async () => {
    const entitle = async (modules: string[]) =>
      put(
        '/platform/tenants/inst_shapla/entitlements',
        {
          version: (await tenant('inst_shapla')).tenant.version,
          submissionKey: key(),
          modules,
          reason: 'Agreed',
        },
        onboarding,
      );
    const open = async () => (await read('/institution', { tenant: 'shapla' })).enabledWorkspaces;
    expect(await open()).toContain('finance');
    expect((await entitle(['admin', 'teacher', 'student'])).status).toBe(200);
    expect(await open()).toEqual(['admin', 'teacher', 'student']);
    await refused(await entitle(['admin', 'campus']), 422, { modules: 'not_in_plan' });
    await refused(await entitle(['teacher']), 422, { modules: 'admin_needed' });
  });

  it('notices that somebody else was faster', async () => {
    const first = await tenant('inst_padma');
    await settings('inst_padma', { whiteLabel: false });
    await refused(
      await put(
        '/platform/tenants/inst_padma/entitlements',
        { version: first.tenant.version, submissionKey: key(), modules: ['admin'], reason: 'x' },
        head,
      ),
      409,
    );
  });
});

describe('subscriptions', () => {
  const change = async (id: string, next: object, caller = billing) => {
    const { subscription: now } = await subscription(id);
    return put(
      `/platform/subscriptions/${id}`,
      { ...now.terms, version: now.version, submissionKey: key(), reason: 'New contract', ...next },
      caller,
    );
  };

  it('prices the launch client by its contract, per student and with the discount', async () => {
    const { subscription: now } = await subscription('sub_rajarbag');
    expect(now).toMatchObject({ model: 'per_student', unitMinor: 3_800, billedStudents: 3_240 });
    const base = 3_240 * 3_800;
    expect(now.nextLines.slice(0, 2).map((line) => line.amountMinor)).toEqual([base, -base / 10]);
  });

  it('keeps issued invoices as they are when the terms or the plan change', async () => {
    const before = (await subscription('sub_rajarbag')).invoices;
    const response = await change('sub_rajarbag', {
      contractPriceMinor: 5_000,
      discountPercent: 0,
    });
    const after: PlatformSubscriptionDetail = await response.json();
    expect(response.status).toBe(200);
    expectToMatch(after, '/platform/subscriptions/{subscriptionId}', 'put', 200);
    expect(after.invoices).toEqual(before);
    expect(after.subscription.nextLines[0]!.amountMinor).toBe(3_240 * 5_000);
  });

  it('refuses terms the plan cannot keep', async () => {
    await refused(await change('sub_jamuna', { currency: 'USD' }), 409, {
      currency: 'fixed_after_trial',
    });
    await refused(await change('sub_jamuna', { planId: 'plan_essential' }), 422, {
      planId: 'modules_missing',
    });
    await refused(await change('sub_jamuna', { discountUntil: '2026-01-01' }), 422, {
      discountUntil: 'past',
    });
    const allowance = { aiIncluded: 100, aiLimit: 50, smsIncluded: 1, smsLimit: null };
    await refused(await change('sub_jamuna', { allowance }), 422, {
      'allowance.aiLimit': 'below_included',
    });
    await refused(await change('sub_jamuna', {}, reviewer), 403);
  });

  it('renews once for each period, and not before its time', async () => {
    const renew = async (id: string, submissionKey = key()) =>
      send(
        `/platform/subscriptions/${id}/renewal`,
        { version: (await subscription(id)).subscription.version, submissionKey },
        billing,
      );
    await refused(await renew('sub_padma'), 409, { renewal: 'too_early' });
    await refused(await renew('sub_meghna'), 409, { renewal: 'not_active' });
    const before = await subscription('sub_shapla');
    expect(before.subscription).toMatchObject({ renewsOn: '2026-11-20', renewable: true });
    const after: PlatformSubscriptionDetail = await (await renew('sub_shapla')).json();
    expect(after.invoices).toHaveLength(before.invoices.length + 1);
    expect(after.invoices[0]).toMatchObject({
      periodStart: '2026-11-20',
      periodEnd: '2026-12-19',
      dueOn: '2026-12-02',
      totalMinor: before.subscription.nextTotalMinor,
    });
    expect(after.subscription.meters.map((meter) => meter.used)).toEqual([0, 0]);
    await refused(await renew('sub_shapla'), 409, { renewal: 'too_early' });
  });

  it('counts usage up to the limit and bills what is above the allowance', async () => {
    const use = (units: number) =>
      send(
        '/platform/subscriptions/sub_shapla/usage',
        { submissionKey: key(), kind: 'ai', units },
        billing,
      );
    const meter = (detail: PlatformSubscriptionDetail) => detail.subscription.meters[0]!;
    const before = meter(await subscription('sub_shapla'));
    await refused(await use(before.limit! - before.used + 1), 409, { units: 'over_limit' });
    const full: PlatformSubscriptionDetail = await (await use(before.limit! - before.used)).json();
    expect(meter(full)).toMatchObject({ state: 'blocked', used: 2_000, overage: 1_000 });
    await refused(await use(1), 409, { units: 'over_limit' });
    expect(full.subscription.nextLines.find((line) => line.kind === 'ai_overage')).toMatchObject({
      quantity: 1_000,
      unitMinor: 220,
      amountMinor: 220_000,
    });
    // A higher limit counts at once.
    const raised = { aiIncluded: 1_000, aiLimit: 3_000, smsIncluded: 8_000, smsLimit: null };
    expect((await change('sub_shapla', { allowance: raised })).status).toBe(200);
    expect((await use(1)).status).toBe(200);
    await refused(
      await send(
        '/platform/subscriptions/sub_teesta/usage',
        { submissionKey: key(), kind: 'sms', units: 1 },
        billing,
      ),
      409,
    );
  });

  it('takes payments in parts, never more than is open, and never twice', async () => {
    const list = await read('/platform/invoices?status=overdue&q=jamuna', billing);
    const invoice: PlatformInvoice = list.items.at(-1);
    const address = `/platform/invoices/${invoice.id}/payments`;
    const body = (amountMinor: number, version = invoice.version) => ({
      version,
      submissionKey: key(),
      amountMinor,
      method: 'bank',
      reference: 'SIM-1',
    });
    await refused(await send(address, body(invoice.outstandingMinor + 1), billing), 422, {
      amountMinor: 'more_than_open',
    });
    const part = body(100);
    const paid = await (await send(address, part, billing)).json();
    expect(paid.outstandingMinor).toBe(invoice.outstandingMinor - 100);
    const twice = await (await send(address, part, billing)).json();
    expect(twice.payments).toHaveLength(paid.payments.length);
    const rest = await (
      await send(address, body(paid.outstandingMinor, paid.version), billing)
    ).json();
    expect(rest).toMatchObject({ status: 'paid', outstandingMinor: 0 });
    await refused(await send(address, body(1, rest.version), billing), 409, {
      amountMinor: 'paid',
    });
    await refused(
      await send(
        `/platform/invoices/${invoice.id}/void`,
        { version: rest.version, submissionKey: key(), reason: 'x' },
        billing,
      ),
      409,
      { reason: 'has_payments' },
    );
  });

  it('never takes from a plan what institutions rely on', async () => {
    const { items } = await read('/platform/plans', head);
    const plan = items.find((item: { id: string }) => item.id === 'plan_standard');
    const { name, description, model, minimumStudents, trialDays, prices, allowance, modules } =
      plan;
    const body = {
      ...{ name, description, model, minimumStudents, trialDays, prices, allowance, modules },
      version: plan.version,
      status: 'active',
      reason: 'x',
    };
    const save = (next: object) =>
      put('/platform/plans/plan_standard', { ...body, submissionKey: key(), ...next }, billing);
    await refused(await save({ model: 'per_student' }), 409, { model: 'in_use' });
    await refused(await save({ prices: [prices[0]] }), 409, { prices: 'in_use' });
    await refused(await save({ modules: ['admin'] }), 409, { modules: 'in_use' });
    const response = await save({ status: 'archived' });
    expectToMatch(await response.json(), '/platform/plans/{planId}', 'put', 200);
    await refused(await send('/platform/tenants', school(), onboarding), 422, {
      planId: 'unknown',
    });
  });

  it('never adds two currencies up, and the parts agree with the whole', async () => {
    const overview: PlatformOverview = await read('/platform/overview?months=12', head);
    const { revenue } = overview;
    // The chart ends with the figure that stands above it.
    expect(overview.studentTrend.at(-1)!.value).toBe(overview.students);
    expect(revenue!.map((item) => item.currency)).toEqual(['BDT', 'USD']);
    for (const { currency, outstandingMinor } of revenue!) {
      const { items } = await read(`/platform/invoices?currency=${currency}&pageSize=100`, head);
      const open = items.reduce(
        (sum: number, item: PlatformInvoice) => sum + item.outstandingMinor,
        0,
      );
      expect(open).toBe(outstandingMinor);
    }
  });
});

describe('requests about data', () => {
  const log = async (id: string, kind: string, retentionMonths: number | null = null) =>
    send(
      `/platform/tenants/${id}/data-requests`,
      {
        submissionKey: key(),
        kind,
        requester: 'Principal',
        reason: 'Written request',
        retentionMonths,
      },
      head,
    );
  const decide = (id: string, decision: string, caller = reviewer) =>
    send(
      `/platform/data-requests/${id}/decision`,
      { version: 1, submissionKey: key(), decision, note: 'Checked' },
      caller,
    );

  it('are approved by somebody else and never open the data here', async () => {
    const made = await (await log('inst_surma', 'export')).json();
    await refused(await decide(made.id, 'approved', head), 409, { decision: 'own_request' });
    const done = await (await decide(made.id, 'approved')).json();
    expectToMatch(done, '/platform/data-requests/{requestId}/decision', 'post', 200);
    expect(done.outcome).toBe('package_prepared');
    expect(JSON.stringify(done)).not.toMatch(/https?:|download/);
  });

  it('change how long records are kept', async () => {
    await refused(await log('inst_surma', 'retention'), 422, { retentionMonths: 'required' });
    const made = await (await log('inst_surma', 'retention', 120)).json();
    await decide(made.id, 'approved');
    expect((await tenant('inst_surma')).retentionMonths).toBe(120);
  });

  it('lead from a deactivation to a suspension that a third decision is needed for', async () => {
    const made = await (await log('inst_surma', 'deactivation')).json();
    expect(await (await decide(made.id, 'approved')).json()).toMatchObject({
      outcome: 'suspension_requested',
    });
    const after = await tenant('inst_surma');
    expect(after.tenant).toMatchObject({ state: 'active', pendingState: 'suspended' });
    const body = { version: 1, submissionKey: key(), decision: 'approved', note: '' };
    const address = `/platform/lifecycle-requests/${after.lifecycle[0]!.id}/decision`;
    await refused(await send(address, body, reviewer), 409, { decision: 'own_request' });
    expect((await send(address, body, head)).status).toBe(200);
    await refused(await log('inst_surma', 'deactivation'), 409, { kind: 'not_possible' });
  });
});

describe('support and operations', () => {
  const save = (next: object, caller = support) =>
    put(
      '/platform/tickets/tkt_1047',
      {
        version: 1,
        submissionKey: key(),
        status: 'in_progress',
        priority: 'urgent',
        assigneeId: 'usr_platform_support',
        note: '',
        ...next,
      },
      caller,
    );

  it('keep the history of a ticket', async () => {
    await refused(await save({}), 422, { note: 'nothing_changed' });
    await refused(await save({ status: 'resolved' }), 422, { note: 'required' });
    await refused(await save({ assigneeId: 'usr_platform_billing' }), 422, {
      assigneeId: 'not_possible',
    });
    await refused(await save({ note: 'x' }, onboarding), 403);
    const response = await save({ status: 'resolved', priority: 'low', note: 'Works again' });
    const detail = await response.json();
    expectToMatch(detail, '/platform/tickets/{ticketId}', 'put', 200);
    expect(detail.history[0].changes.map((item: { field: string }) => item.field)).toEqual([
      'status',
      'priority',
    ]);
  });

  it('let the health of a service follow from its incidents', async () => {
    const state = async (id: string) =>
      (await read('/platform/health', head)).services.find((item: { id: string }) => item.id === id)
        .state;
    expect(await state('ai')).toBe('operational');
    const response = await send(
      '/platform/incidents',
      {
        submissionKey: key(),
        title: 'AI is not reachable',
        impact: 'outage',
        serviceIds: ['ai'],
        message: 'We are looking into it',
      },
      head,
    );
    const incident = await response.json();
    expectToMatch(incident, '/platform/incidents', 'post', 201);
    expect(await state('ai')).toBe('outage');
    const update = { version: 1, status: 'resolved', message: 'Works again' };
    const address = `/platform/incidents/${incident.id}/updates`;
    await refused(await send(address, { ...update, submissionKey: key() }, support), 403);
    expect((await send(address, { ...update, submissionKey: key() }, head)).status).toBe(200);
    expect(await state('ai')).toBe('operational');
    await refused(await send(address, { ...update, submissionKey: key() }, head), 409);
  });
});

describe('the rights of operators', () => {
  const save = (id: string, next: object, caller = head) =>
    put(
      `/platform/operators/${id}`,
      {
        version: 1,
        submissionKey: key(),
        permissions: [
          'platform.institutions.view',
          'platform.operators.view',
          'platform.operators.manage',
        ],
        tenantIds: null,
        active: true,
        reason: 'New task',
        ...next,
      },
      caller,
    );

  it('count from the next request on', async () => {
    await refused(await call('/platform/operators', billing), 403);
    const before: Session = await read('/session', billing);
    expect((await save('usr_platform_billing', {})).status).toBe(200);
    expect((await call('/platform/operators', billing)).status).toBe(200);
    await refused(await call('/platform/invoices', billing), 403);
    const after: Session = await read('/session', billing);
    expect(after.accessVersion).not.toBe(before.accessVersion);
  });

  it('cannot be changed for oneself, or beyond what one holds', async () => {
    await refused(await save('usr_platform', {}), 403, { permissions: 'self' });
    await refused(await save('usr_platform_support', {}, reviewer), 403);
    await save('usr_platform_billing', {});
    // Now a small administrator: may not touch somebody with more, nor hand out more.
    await refused(await save('usr_platform_review', {}, billing), 403, {
      permissions: 'holds_more',
    });
    await refused(await save('usr_platform', {}, billing), 403, { permissions: 'holds_more' });
    await refused(
      await save('usr_platform_onboarding', { permissions: ['platform.billing.manage'] }),
      422,
      { permissions: 'needs_view' },
    );
  });

  it('end at once for an operator who is switched off', async () => {
    await save('usr_platform_onboarding', { active: false });
    await refused(await call('/platform/tenants', onboarding), 403);
    await refused(
      await send('/auth/login', { institutionalId: 'ZS-0002', password: demoPassword }),
      403,
    );
  });

  it('leave a trace that nothing can change', async () => {
    await save('usr_platform_billing', {});
    const { items } = await read('/platform/audit?resource=operator', reviewer);
    expect(items[0]).toMatchObject({ operator: { id: 'usr_platform' }, reason: 'New task' });
    for (const method of ['POST', 'PUT', 'DELETE']) {
      expect((await raw(`/platform/audit/${items[0].id}`, method)).status).toBe(404);
    }
  });
});

describe('the records of the platform', () => {
  it('belong to one browser and never mix with those of a school', async () => {
    const other = '1'.repeat(32);
    await send('/platform/tenants', school(), head);
    expect((await read('/platform/tenants', { ...head, browser: other })).pageInfo.total).toBe(12);
    expect(Object.keys(readDataset(testBrowser, 'rajarbag'))).not.toContain('tenants');
  });
  it('tell when an invoice becomes overdue, as the days go by', async () => {
    const status = async () => (await subscription('sub_surma')).subscription.status;
    await send(
      '/platform/subscriptions/sub_surma/renewal',
      { version: 1, submissionKey: key() },
      billing,
    );
    expect(await status()).toBe('active');
    clock.now = '2026-12-20T10:00:00+06:00';
    expect(await status()).toBe('past_due');
  });
});
