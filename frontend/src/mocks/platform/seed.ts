import type {
  LocalizedText,
  PlatformAccess,
  PlatformAllowance,
  PlatformServiceState,
  PlatformTenantState,
  PlatformTerms,
  WorkspaceId,
} from '@/api/types';
import { platformPermissions } from '@/platform/saas/access';
import {
  addDays,
  daysToPay,
  invoiceLines,
  monthsIn,
  periodOf,
  priceIn,
  totalOf,
} from '@/platform/saas/billing';
import { meterOf } from '@/platform/saas/usage';
import { addMonths } from '@/platform/assets/value';
import { demoDate } from '../fixtures/school';
import { institutions } from '../fixtures/institutions';
import type {
  InvoiceRow,
  OperatorRow,
  PlanRow,
  PlatformData,
  SubscriptionRow,
  TenantRow,
} from './types';

/** Raise this whenever the shape below changes. Older saved files are then left aside. */
export const platformVersion = 'platform-1';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });

export const accessOf = (row: OperatorRow): PlatformAccess => ({
  staffId: row.staffId,
  title: row.title,
  permissions: row.permissions,
  tenantIds: row.tenantIds,
});

export const operators: readonly OperatorRow[] = [
  {
    id: 'usr_platform',
    version: 1,
    staffId: 'ZS-0001',
    name: text('Imran Hossain', 'ইমরান হোসেন'),
    title: text('Head of operations', 'অপারেশনস প্রধান'),
    permissions: [...platformPermissions],
    tenantIds: null,
    active: true,
  },
  {
    id: 'usr_platform_onboarding',
    version: 1,
    staffId: 'ZS-0002',
    name: text('Sadia Karim', 'সাদিয়া করিম'),
    title: text('Onboarding lead', 'অনবোর্ডিং প্রধান'),
    permissions: [
      'platform.institutions.view',
      'platform.institutions.manage',
      'platform.support.view',
    ],
    tenantIds: null,
    active: true,
  },
  {
    id: 'usr_platform_billing',
    version: 1,
    staffId: 'ZS-0003',
    name: text('Tanvir Alam', 'তানভীর আলম'),
    title: text('Billing officer', 'বিলিং কর্মকর্তা'),
    permissions: ['platform.institutions.view', 'platform.billing.view', 'platform.billing.manage'],
    tenantIds: null,
    active: true,
  },
  {
    id: 'usr_platform_support',
    version: 1,
    staffId: 'ZS-0004',
    name: text('Rumana Islam', 'রুমানা ইসলাম'),
    title: text('Support engineer', 'সহায়তা প্রকৌশলী'),
    permissions: [
      'platform.institutions.view',
      'platform.support.view',
      'platform.support.manage',
      'platform.operations.view',
    ],
    tenantIds: ['inst_shapla', 'inst_meghna', 'inst_surma'],
    active: true,
  },
  {
    id: 'usr_platform_review',
    version: 1,
    staffId: 'ZS-0005',
    name: text('Nadia Rahman', 'নাদিয়া রহমান'),
    title: text('Compliance reviewer', 'কমপ্লায়েন্স পর্যালোচক'),
    permissions: [
      'platform.institutions.view',
      'platform.lifecycle.approve',
      'platform.requests.review',
      'platform.operators.view',
      'platform.audit.view',
    ],
    tenantIds: null,
    active: true,
  },
];

const everyModule = institutions[0]!.enabledWorkspaces;
const basic: WorkspaceId[] = ['admin', 'leadership', 'teacher', 'student', 'guardian'];

const plans: PlanRow[] = [
  {
    id: 'plan_essential',
    version: 1,
    name: text('Essential', 'এসেনশিয়াল'),
    description: text(
      'The daily work of a small school, for one fixed price.',
      'ছোট স্কুলের প্রতিদিনের কাজ, একটি নির্দিষ্ট মূল্যে।',
    ),
    model: 'fixed',
    minimumStudents: 0,
    trialDays: 30,
    prices: [
      {
        currency: 'BDT',
        monthlyMinor: 850_000,
        yearlyMinor: 8_500_000,
        aiOverageMinor: 250,
        smsOverageMinor: 60,
      },
    ],
    allowance: { aiIncluded: 200, aiLimit: 400, smsIncluded: 2_000, smsLimit: 4_000 },
    modules: basic,
    status: 'active',
  },
  {
    id: 'plan_standard',
    version: 1,
    name: text('Standard', 'স্ট্যান্ডার্ড'),
    description: text(
      'Adds examinations, fees and staff, still for one fixed price.',
      'পরীক্ষা, ফি ও কর্মী ব্যবস্থাপনাসহ, একটি নির্দিষ্ট মূল্যে।',
    ),
    model: 'fixed',
    minimumStudents: 0,
    trialDays: 30,
    prices: [
      {
        currency: 'BDT',
        monthlyMinor: 2_200_000,
        yearlyMinor: 22_000_000,
        aiOverageMinor: 220,
        smsOverageMinor: 55,
      },
      {
        currency: 'USD',
        monthlyMinor: 24_000,
        yearlyMinor: 240_000,
        aiOverageMinor: 3,
        smsOverageMinor: 2,
      },
    ],
    allowance: { aiIncluded: 1_000, aiLimit: 2_000, smsIncluded: 8_000, smsLimit: 16_000 },
    modules: [...basic, 'examinations', 'finance', 'hr'],
    status: 'active',
  },
  {
    id: 'plan_campus',
    version: 1,
    name: text('Campus', 'ক্যাম্পাস'),
    description: text(
      'Every module, priced for each active student.',
      'সব মডিউল, প্রতি সক্রিয় শিক্ষার্থী হিসাবে মূল্য।',
    ),
    model: 'per_student',
    minimumStudents: 300,
    trialDays: 45,
    prices: [
      {
        currency: 'BDT',
        monthlyMinor: 4_500,
        yearlyMinor: 45_000,
        aiOverageMinor: 200,
        smsOverageMinor: 50,
      },
      {
        currency: 'USD',
        monthlyMinor: 60,
        yearlyMinor: 600,
        aiOverageMinor: 3,
        smsOverageMinor: 2,
      },
    ],
    allowance: { aiIncluded: 5_000, aiLimit: null, smsIncluded: 30_000, smsLimit: 60_000 },
    modules: everyModule,
    status: 'active',
  },
  {
    id: 'plan_pilot',
    version: 1,
    name: text('Pilot 2025', 'পাইলট ২০২৫'),
    description: text(
      'The first schools. No longer offered.',
      'প্রথম দিকের স্কুলগুলোর জন্য। এখন আর দেওয়া হয় না।',
    ),
    model: 'fixed',
    minimumStudents: 0,
    trialDays: 30,
    prices: [
      {
        currency: 'BDT',
        monthlyMinor: 500_000,
        yearlyMinor: null,
        aiOverageMinor: 250,
        smsOverageMinor: 60,
      },
    ],
    allowance: { aiIncluded: 100, aiLimit: 100, smsIncluded: 1_000, smsLimit: 1_000 },
    modules: basic,
    status: 'archived',
  },
];

interface School {
  key: string;
  name: LocalizedText;
  short: LocalizedText;
  place: LocalizedText;
  colours: [string, string, string, string];
  state: PlatformTenantState;
  plan: string;
  students: number;
  /** When it joined, and for a trial when that ends. */
  since: string;
  trialEnds?: string;
  campuses?: LocalizedText[];
  modules?: WorkspaceId[];
  terms?: Partial<PlatformTerms>;
  /** How many of the latest invoices nobody has paid, and how much of the first of them came in. */
  unpaid?: number;
  partly?: number;
  /** Compares how much it uses with an ordinary school. */
  ai?: number;
  sms?: number;
  whiteLabel?: boolean;
}

const main = [text('Main campus', 'প্রধান ক্যাম্পাস')];
const fictional = (en: string, bn: string) => text(`Fictional school, ${en}`, `কাল্পনিক স্কুল, ${bn}`);

/** Everything about these schools is invented, also the figures of the launch client. */
const schools: School[] = [
  {
    key: 'rajarbag',
    name: institutions[0]!.name,
    short: institutions[0]!.shortName,
    place: institutions[0]!.address,
    colours: ['', '', '', ''],
    state: 'active',
    plan: 'plan_campus',
    students: 3_240,
    since: '2025-10-01',
    terms: { contractPriceMinor: 3_800, discountPercent: 10, discountUntil: '2027-06-30' },
  },
  {
    key: 'shapla',
    name: institutions[1]!.name,
    short: institutions[1]!.shortName,
    place: institutions[1]!.address,
    colours: ['', '', '', ''],
    state: 'active',
    plan: 'plan_standard',
    students: 860,
    since: '2026-01-20',
    modules: institutions[1]!.enabledWorkspaces,
  },
  {
    key: 'meghna',
    name: institutions[2]!.name,
    short: institutions[2]!.shortName,
    place: institutions[2]!.address,
    colours: ['', '', '', ''],
    state: 'trial',
    plan: 'plan_standard',
    students: 1_120,
    since: '2026-11-05',
    trialEnds: '2026-12-05',
    modules: institutions[2]!.enabledWorkspaces,
  },
  {
    key: 'padma',
    name: text('Padma Valley Academy', 'পদ্মা ভ্যালি একাডেমি'),
    short: text('Padma Valley', 'পদ্মা ভ্যালি'),
    place: fictional('Rajshahi', 'রাজশাহী'),
    colours: ['#1F5FA8', '#12304F', '#2F7FC4', '#E8A33D'],
    state: 'active',
    plan: 'plan_campus',
    students: 1_480,
    since: '2026-02-10',
    campuses: [...main, text('Junior campus', 'জুনিয়র ক্যাম্পাস')],
    terms: { interval: 'yearly', discountPercent: 5 },
    whiteLabel: true,
  },
  {
    key: 'jamuna',
    name: text('Jamuna Residential School', 'যমুনা আবাসিক স্কুল'),
    short: text('Jamuna Residential', 'যমুনা আবাসিক'),
    place: fictional('Sirajganj', 'সিরাজগঞ্জ'),
    colours: ['#7A3E12', '#3D1F0A', '#A65A22', '#E3B04B'],
    state: 'active',
    plan: 'plan_standard',
    students: 940,
    since: '2025-12-08',
    unpaid: 2,
    partly: 1_000_000,
    sms: 1.5,
  },
  {
    key: 'karnaphuli',
    name: text('Karnaphuli International School', 'কর্ণফুলী ইন্টারন্যাশনাল স্কুল'),
    short: text('Karnaphuli Intl.', 'কর্ণফুলী ইন্টা.'),
    place: fictional('Chattogram', 'চট্টগ্রাম'),
    colours: ['#0F5C63', '#0A3338', '#178A94', '#F2A65A'],
    state: 'active',
    plan: 'plan_campus',
    students: 720,
    since: '2026-03-25',
    terms: { currency: 'USD' },
    whiteLabel: true,
  },
  {
    key: 'surma',
    name: text("Surma Girls' High School", 'সুরমা বালিকা উচ্চ বিদ্যালয়'),
    short: text('Surma Girls', 'সুরমা বালিকা'),
    place: fictional('Sylhet', 'সিলেট'),
    colours: ['#8A2C6E', '#451437', '#B0488F', '#F0B429'],
    state: 'active',
    plan: 'plan_essential',
    students: 410,
    since: '2026-05-02',
    ai: 0.9,
  },
  {
    key: 'sangu',
    name: text('Sangu Hill School', 'সাঙ্গু হিল স্কুল'),
    short: text('Sangu Hill', 'সাঙ্গু হিল'),
    place: fictional('Bandarban', 'বান্দরবান'),
    colours: ['#2E6B2E', '#173617', '#4A8F4A', '#E5B53A'],
    state: 'active',
    plan: 'plan_standard',
    students: 530,
    since: '2026-07-15',
    terms: { currency: 'USD', interval: 'yearly', contractPriceMinor: 210_000 },
  },
  {
    key: 'teesta',
    name: text('Teesta Public School', 'তিস্তা পাবলিক স্কুল'),
    short: text('Teesta Public', 'তিস্তা পাবলিক'),
    place: fictional('Rangpur', 'রংপুর'),
    colours: ['#3B4CA0', '#1D2650', '#5B6CC4', '#E9A23B'],
    state: 'suspended',
    plan: 'plan_essential',
    students: 300,
    since: '2026-02-18',
    unpaid: 3,
  },
  {
    key: 'rupsha',
    name: text('Rupsha Technical Institute', 'রূপসা টেকনিক্যাল ইনস্টিটিউট'),
    short: text('Rupsha Technical', 'রূপসা টেকনিক্যাল'),
    place: fictional('Khulna', 'খুলনা'),
    colours: ['#5A4A1E', '#2F260E', '#86702F', '#D9A441'],
    state: 'archived',
    plan: 'plan_pilot',
    students: 0,
    since: '2025-11-03',
  },
  {
    key: 'madhumati',
    name: text('Madhumati Kindergarten', 'মধুমতি কিন্ডারগার্টেন'),
    short: text('Madhumati', 'মধুমতি'),
    place: fictional('Gopalganj', 'গোপালগঞ্জ'),
    colours: ['#B03A2E', '#5B1A14', '#D15A4C', '#F4C04E'],
    state: 'trial',
    plan: 'plan_essential',
    students: 140,
    since: '2026-10-14',
    trialEnds: '2026-11-13',
  },
  {
    key: 'titas',
    name: text('Titas Ideal School', 'তিতাস আইডিয়াল স্কুল'),
    short: text('Titas Ideal', 'তিতাস আইডিয়াল'),
    place: fictional('Brahmanbaria', 'ব্রাহ্মণবাড়িয়া'),
    colours: ['#1B6E8C', '#0D3746', '#2E93B8', '#EFA93C'],
    state: 'trial',
    plan: 'plan_campus',
    students: 260,
    since: '2026-10-28',
    trialEnds: '2026-12-12',
  },
];

const thisMonth = demoDate.slice(0, 7);
/** The last twelve months, the present one last. */
const months = Array.from({ length: 12 }, (_, index) =>
  addMonths(`${thisMonth}-01`, index - 11).slice(0, 7),
);

/** A little up and down, always the same for the same school and month. */
const wave = (seed: number) => 0.9 + ((seed * 37) % 21) / 100;

function tenantOf(school: School, index: number): TenantRow {
  const real = institutions.find((item) => item.slug === school.key);
  const [primary, signature, secondary, sun] = school.colours;
  const joined = school.since.slice(0, 7);
  const lastActive = school.state === 'archived' ? '2026-05' : thisMonth;
  const studentsIn = (month: string, at: number) =>
    month < joined || month > lastActive
      ? 0
      : Math.round((school.students || 180) * (1 - (11 - at) * 0.012));
  return {
    id: `inst_${school.key}`,
    version: 1,
    slug: school.key,
    name: school.name,
    shortName: school.short,
    address: school.place,
    state: school.state,
    hasSite: Boolean(real),
    campuses: school.campuses ?? main,
    modules: [...(school.modules ?? plans.find((plan) => plan.id === school.plan)!.modules)],
    configuration: {
      defaultLanguage: 'en',
      timeZone: 'Asia/Dhaka',
      theme: real?.theme ?? {
        primary: primary!,
        signature: signature!,
        secondary: secondary!,
        sun: sun!,
      },
      domain: `${school.key}.example`,
      whiteLabel: school.whiteLabel ?? false,
    },
    createdOn: school.since,
    trialEndsOn: school.trialEnds ?? null,
    retentionMonths: 84,
    invitation: {
      name: text('First administrator', 'প্রথম প্রশাসক'),
      email: `admin@${school.key}.example`,
      status: school.key === 'madhumati' ? 'expired' : school.key === 'titas' ? 'sent' : 'accepted',
      sentAt: `${school.since}T10:00:00+06:00`,
      expiresOn: addDays(school.since, 7),
    },
    students: months.map((month, at) => ({ month, value: studentsIn(month, at) })),
    usage: months.map((month, at) => {
      const students = studentsIn(month, at);
      const part = month === thisMonth ? 0.55 : 1;
      return {
        month,
        ai: Math.round(students * 0.5 * (school.ai ?? 1) * part * wave(index * 5 + at)),
        sms: Math.round(students * 6 * (school.sms ?? 1) * part * wave(index * 3 + at)),
      };
    }),
  };
}

const usageFrom = (tenant: TenantRow, from: string, to: string) => {
  const rows = tenant.usage.filter((row) => row.month >= from.slice(0, 7) && row.month < to);
  const sum = (kind: 'ai' | 'sms') => rows.reduce((total, row) => total + row[kind], 0);
  return { ai: sum('ai'), sms: sum('sms') };
};

const studentsOn = (tenant: TenantRow, day: string) =>
  tenant.students.find((row) => row.month === day.slice(0, 7))?.value ?? 0;

function billingOf(school: School, tenant: TenantRow) {
  const plan = plans.find((item) => item.id === school.plan)!;
  const terms: PlatformTerms = {
    planId: plan.id,
    currency: 'BDT',
    interval: 'monthly',
    contractPriceMinor: null,
    discountPercent: 0,
    discountUntil: null,
    autoRenew: school.state !== 'archived',
    allowance: null,
    ...school.terms,
  };
  const price = priceIn(plan, terms.currency)!;
  const allowance: PlatformAllowance = plan.allowance;
  const last =
    school.state === 'suspended'
      ? '2026-10-20'
      : school.state === 'archived'
        ? '2026-05-20'
        : demoDate;
  let number = 1;
  while (periodOf(school.since, terms.interval, number).next <= last) number += 1;
  const current = periodOf(school.since, terms.interval, number);
  const subscription: SubscriptionRow = {
    id: `sub_${school.key}`,
    version: 1,
    tenantId: tenant.id,
    terms,
    startedOn: school.since,
    running: {
      anchorOn: school.since,
      number,
      interval: terms.interval,
      currency: terms.currency,
      allowance,
      aiOverageMinor: price.aiOverageMinor,
      smsOverageMinor: price.smsOverageMinor,
      ...usageFrom(tenant, current.start, '9999'),
    },
  };
  if (school.state === 'trial') return { subscription, invoices: [] };
  const invoices: InvoiceRow[] = [];
  for (let at = 1; at <= number; at += 1) {
    const period = periodOf(school.since, terms.interval, at);
    if (period.start.slice(0, 7) < months[0]!) continue;
    const before = at > 1 ? periodOf(school.since, terms.interval, at - 1).start : null;
    const used = before ? usageFrom(tenant, before, period.start.slice(0, 7)) : { ai: 0, sms: 0 };
    const length = monthsIn[terms.interval];
    const lines = invoiceLines({
      plan,
      terms,
      activeStudents: studentsOn(tenant, period.start),
      periodStart: period.start,
      overage: {
        ai: meterOf('ai', used.ai, allowance, length).overage,
        sms: meterOf('sms', used.sms, allowance, length).overage,
        aiMinor: price.aiOverageMinor,
        smsMinor: price.smsOverageMinor,
      },
    });
    const unpaid = number - at < (school.unpaid ?? 0);
    const partly = number - at === (school.unpaid ?? 0) - 1 ? (school.partly ?? 0) : 0;
    const amountMinor = unpaid ? partly : totalOf(lines);
    const paidOn = addDays(period.start, 2 + (at % 9));
    const waits = paidOn > demoDate;
    invoices.push({
      id: `pinv_${school.key}_${at}`,
      version: 1,
      number: '',
      tenantId: tenant.id,
      subscriptionId: subscription.id,
      currency: terms.currency,
      issuedOn: period.start,
      dueOn: addDays(period.start, daysToPay),
      periodStart: period.start,
      periodEnd: period.end,
      lines,
      payments:
        amountMinor > 0 && !waits
          ? [
              {
                id: `ppay_${school.key}_${at}`,
                receivedOn: paidOn,
                amountMinor,
                method: at % 3 === 0 ? 'mobile_banking' : 'bank',
                reference: `SIM-${school.key.slice(0, 3).toUpperCase()}-${String(at).padStart(3, '0')}`,
                byId: 'usr_platform_billing',
              },
            ]
          : [],
      voidReason: '',
    });
  }
  return { subscription, invoices };
}

const good = (bad: Record<number, PlatformServiceState> = {}) =>
  Array.from({ length: 29 }, (_, index) => bad[index] ?? ('operational' as const));

type Ticket = PlatformData['tickets'][number];

function ticket(
  number: number,
  school: string,
  subject: LocalizedText,
  description: LocalizedText,
  rest: Pick<Ticket, 'category' | 'priority' | 'status' | 'assigneeId' | 'openedAt'> & {
    updatedAt?: string;
    note?: LocalizedText;
  },
): Ticket {
  const { note, updatedAt, ...facts } = rest;
  const id = `tkt_${number}`;
  return {
    id,
    version: 1,
    number: `ZS-T-${number}`,
    tenantId: `inst_${school}`,
    subject,
    description,
    contact: text('School office', 'স্কুল অফিস'),
    ...facts,
    updatedAt: updatedAt ?? facts.openedAt,
    history: [
      {
        id: `${id}_1`,
        at: facts.openedAt,
        byId: null,
        changes: [],
        note: text('The institution opened this ticket.', 'প্রতিষ্ঠান এই টিকিটটি খুলেছে।'),
      },
      ...(note
        ? [{ id: `${id}_2`, at: updatedAt!, byId: facts.assigneeId, changes: [], note }]
        : []),
    ],
  };
}

const tickets: Ticket[] = [
  ticket(
    1048,
    'jamuna',
    text('Payment recorded twice?', 'পরিশোধ কি দুবার লেখা হয়েছে?'),
    text(
      'The office asks which of its two open subscription invoices the last transfer was counted for.',
      'অফিস জানতে চায়, সর্বশেষ টাকা পাঠানোটি কোন খোলা সাবস্ক্রিপশন ইনভয়েসে ধরা হয়েছে।',
    ),
    {
      category: 'billing',
      priority: 'high',
      status: 'open',
      assigneeId: null,
      openedAt: '2026-11-17T09:10:00+06:00',
    },
  ),
  ticket(
    1047,
    'shapla',
    text('Notices arrive late', 'নোটিশ দেরিতে পৌঁছায়'),
    text(
      'Messages to guardians took more than twenty minutes on two mornings.',
      'দুই সকালে অভিভাবকদের বার্তা পৌঁছাতে বিশ মিনিটের বেশি লেগেছে।',
    ),
    {
      category: 'performance',
      priority: 'urgent',
      status: 'in_progress',
      assigneeId: 'usr_platform_support',
      openedAt: '2026-11-16T11:25:00+06:00',
      updatedAt: '2026-11-16T12:05:00+06:00',
      note: text(
        'Connected with the delay at the SMS gateway.',
        'এসএমএস গেটওয়ের বিলম্বের সঙ্গে সম্পর্কিত।',
      ),
    },
  ),
  ticket(
    1046,
    'meghna',
    text('How to add a second shift', 'দ্বিতীয় শিফট যোগ করার নিয়ম'),
    text(
      'The new administrator would like a short walk through the setup of shifts.',
      'নতুন প্রশাসক শিফট সেটআপ বিষয়ে সংক্ষিপ্ত নির্দেশনা চান।',
    ),
    {
      category: 'training',
      priority: 'normal',
      status: 'waiting',
      assigneeId: 'usr_platform_support',
      openedAt: '2026-11-15T10:00:00+06:00',
      updatedAt: '2026-11-15T15:30:00+06:00',
      note: text(
        'Sent the guide and proposed a call.',
        'নির্দেশিকা পাঠানো হয়েছে এবং ফোনে কথা বলার প্রস্তাব দেওয়া হয়েছে।',
      ),
    },
  ),
  ticket(
    1045,
    'karnaphuli',
    text('Own web address', 'নিজস্ব ওয়েব ঠিকানা'),
    text('The school wants its pages under its own domain.', 'স্কুলটি নিজের ডোমেইনে পাতাগুলো চায়।'),
    {
      category: 'configuration',
      priority: 'normal',
      status: 'open',
      assigneeId: 'usr_platform',
      openedAt: '2026-11-14T14:20:00+06:00',
    },
  ),
  ticket(
    1044,
    'surma',
    text('Administrator cannot sign in', 'প্রশাসক সাইন ইন করতে পারছেন না'),
    text(
      'The account was locked after several attempts.',
      'কয়েকবার চেষ্টার পর অ্যাকাউন্টটি বন্ধ হয়ে গেছে।',
    ),
    {
      category: 'access',
      priority: 'high',
      status: 'resolved',
      assigneeId: 'usr_platform_support',
      openedAt: '2026-11-12T08:45:00+06:00',
      updatedAt: '2026-11-12T09:30:00+06:00',
      note: text(
        'It opened again by itself. The school reset the password.',
        'এটি নিজে থেকেই আবার খুলেছে। স্কুল পাসওয়ার্ড বদলে নিয়েছে।',
      ),
    },
  ),
  ticket(
    1043,
    'padma',
    text('Colours of the junior campus', 'জুনিয়র ক্যাম্পাসের রং'),
    text(
      'Asks whether the two campuses can have different colours.',
      'দুই ক্যাম্পাসে আলাদা রং রাখা যায় কি না জানতে চায়।',
    ),
    {
      category: 'configuration',
      priority: 'low',
      status: 'closed',
      assigneeId: 'usr_platform',
      openedAt: '2026-11-03T13:00:00+06:00',
      updatedAt: '2026-11-04T10:15:00+06:00',
      note: text('One set of colours for an institution.', 'এক প্রতিষ্ঠানে এক সেট রং।'),
    },
  ),
];

export function createPlatform(): PlatformData {
  const tenants = schools.map(tenantOf);
  const billing = schools.map((school, index) => billingOf(school, tenants[index]!));
  const invoices = billing
    .flatMap((item) => item.invoices)
    .sort((a, b) => a.issuedOn.localeCompare(b.issuedOn) || a.id.localeCompare(b.id));
  invoices.forEach((invoice, index) => {
    invoice.number = `ZS-INV-${String(index + 1).padStart(5, '0')}`;
  });
  return {
    version: platformVersion,
    created: 0,
    tenants,
    plans: structuredClone(plans),
    subscriptions: billing.map((item) => item.subscription),
    invoices,
    lifecycle: [
      {
        id: 'plr_2',
        version: 1,
        tenantId: 'inst_titas',
        from: 'trial',
        to: 'active',
        reason: 'The school signed the agreement.',
        status: 'pending',
        requestedById: 'usr_platform_onboarding',
        requestedAt: '2026-11-16T16:40:00+06:00',
        decidedById: null,
        decidedAt: null,
        note: '',
      },
      {
        id: 'plr_1',
        version: 2,
        tenantId: 'inst_teesta',
        from: 'active',
        to: 'suspended',
        reason: 'Three invoices are open after two reminders.',
        status: 'approved',
        requestedById: 'usr_platform',
        requestedAt: '2026-10-26T10:00:00+06:00',
        decidedById: 'usr_platform_review',
        decidedAt: '2026-10-27T09:20:00+06:00',
        note: 'The school was informed.',
      },
    ],
    dataRequests: [
      {
        id: 'pdr_2',
        version: 1,
        number: 'ZS-D-0012',
        tenantId: 'inst_padma',
        kind: 'export',
        requester: 'Office of the principal',
        reason: 'A yearly copy for the archive of the school.',
        retentionMonths: null,
        status: 'pending',
        loggedById: 'usr_platform_onboarding',
        loggedAt: '2026-11-15T12:10:00+06:00',
        decidedById: null,
        decidedAt: null,
        note: '',
        outcome: null,
      },
      {
        id: 'pdr_1',
        version: 2,
        number: 'ZS-D-0011',
        tenantId: 'inst_rupsha',
        kind: 'export',
        requester: 'Board of the institute',
        reason: 'The institute closed in May.',
        retentionMonths: null,
        status: 'approved',
        loggedById: 'usr_platform',
        loggedAt: '2026-05-21T11:00:00+06:00',
        decidedById: 'usr_platform_review',
        decidedAt: '2026-05-22T10:30:00+06:00',
        note: '',
        outcome: 'package_prepared',
      },
    ],
    tickets: structuredClone(tickets),
    services: [
      { id: 'web', name: text('School sites', 'স্কুলের সাইট'), latencyMs: 142, days: good() },
      {
        id: 'sign_in',
        name: text('Sign-in', 'সাইন ইন'),
        latencyMs: 96,
        days: good({ 11: 'degraded' }),
      },
      { id: 'records', name: text('Records', 'রেকর্ড'), latencyMs: 61, days: good() },
      {
        id: 'sms',
        name: text('SMS gateway', 'এসএমএস গেটওয়ে'),
        latencyMs: 870,
        days: good({ 6: 'outage', 28: 'degraded' }),
      },
      {
        id: 'ai',
        name: text('AI assistant', 'এআই সহকারী'),
        latencyMs: 1_240,
        days: good({ 19: 'degraded' }),
      },
      { id: 'files', name: text('Documents', 'নথিপত্র'), latencyMs: 118, days: good() },
    ],
    incidents: [
      {
        id: 'inc_2',
        version: 2,
        number: 'ZS-I-0032',
        title: text('SMS messages are delayed', 'এসএমএস পৌঁছাতে দেরি হচ্ছে'),
        impact: 'degraded',
        status: 'identified',
        serviceIds: ['sms'],
        startedAt: '2026-11-16T10:50:00+06:00',
        resolvedAt: null,
        updates: [
          {
            id: 'inc_2_2',
            at: '2026-11-16T12:00:00+06:00',
            byId: 'usr_platform',
            status: 'identified',
            message: text(
              'One of two routes is slow. Messages are sent over the other.',
              'দুটি পথের একটি ধীর। বার্তা অন্য পথে পাঠানো হচ্ছে।',
            ),
          },
          {
            id: 'inc_2_1',
            at: '2026-11-16T10:50:00+06:00',
            byId: 'usr_platform',
            status: 'investigating',
            message: text('Messages arrive late.', 'বার্তা দেরিতে পৌঁছাচ্ছে।'),
          },
        ],
      },
      {
        id: 'inc_1',
        version: 2,
        number: 'ZS-I-0031',
        title: text('SMS gateway not reachable', 'এসএমএস গেটওয়েতে সংযোগ নেই'),
        impact: 'outage',
        status: 'resolved',
        serviceIds: ['sms'],
        startedAt: '2026-10-25T07:30:00+06:00',
        resolvedAt: '2026-10-25T09:05:00+06:00',
        updates: [
          {
            id: 'inc_1_1',
            at: '2026-10-25T09:05:00+06:00',
            byId: 'usr_platform',
            status: 'resolved',
            message: text(
              'The gateway works again. Waiting messages were sent.',
              'গেটওয়ে আবার চালু। অপেক্ষমাণ বার্তাগুলো পাঠানো হয়েছে।',
            ),
          },
        ],
      },
    ],
    operators: structuredClone([...operators]),
    audit: [
      {
        id: 'pau_3',
        at: '2026-11-16T16:40:00+06:00',
        operatorId: 'usr_platform_onboarding',
        action: 'requested',
        resource: 'lifecycle',
        resourceId: 'plr_2',
        resourceName: schools.find((item) => item.key === 'titas')!.name,
        tenantId: 'inst_titas',
        changes: [{ field: 'state', before: 'trial', after: 'active' }],
        reason: 'The school signed the agreement.',
      },
      {
        id: 'pau_2',
        at: '2026-11-05T10:00:00+06:00',
        operatorId: 'usr_platform_onboarding',
        action: 'created',
        resource: 'tenant',
        resourceId: 'inst_meghna',
        resourceName: institutions[2]!.name,
        tenantId: 'inst_meghna',
        changes: [{ field: 'state', before: '', after: 'trial' }],
        reason: '',
      },
      {
        id: 'pau_1',
        at: '2026-10-27T09:20:00+06:00',
        operatorId: 'usr_platform_review',
        action: 'approved',
        resource: 'lifecycle',
        resourceId: 'plr_1',
        resourceName: schools.find((item) => item.key === 'teesta')!.name,
        tenantId: 'inst_teesta',
        changes: [{ field: 'state', before: 'active', after: 'suspended' }],
        reason: 'The school was informed.',
      },
    ],
    requests: [],
  };
}
