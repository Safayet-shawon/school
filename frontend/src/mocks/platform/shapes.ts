import { workspaces } from '@/platform/navigation/workspaces';
import { platformPermissions } from '@/platform/saas/access';
import type { Check } from '../rules/shape';
import {
  bothNames,
  day,
  flag,
  id,
  list,
  nullable,
  oneOf,
  record,
  submissionKey,
  version,
  whole,
  words,
} from '../rules/shape';

/** What the contract allows, field by field. Compared before anything is read or saved. */
const reason = words(500, { required: true });
const sent = { submissionKey };
const change = { version, submissionKey };

const colour: Check = (value, at, fields) => {
  if (typeof value !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(value)) fields[at] = 'malformed';
};
const slug: Check = (value, at, fields) => {
  words(30, { required: true })(value, at, fields);
  if (!fields[at] && !/^[a-z][a-z0-9-]{2,29}$/.test(value as string)) fields[at] = 'malformed';
};
const theme = record({ primary: colour, signature: colour, secondary: colour, sun: colour });
const moduleIds = workspaces.map((item) => item.slug).filter((slug) => slug !== 'platform');
const modules = list(oneOf(moduleIds), { most: 10, tooMany: 'too_many', unique: true });
export const timeZones = ['Asia/Dhaka', 'Asia/Kolkata', 'Asia/Dubai', 'UTC'] as const;
const language = oneOf(['en', 'bn']);
const currency = oneOf(['BDT', 'USD']);
const interval = oneOf(['monthly', 'yearly']);
const state = oneOf(['trial', 'active', 'suspended', 'archived']);

const units = whole(0, 10_000_000);
const allowance = record({
  aiIncluded: units,
  aiLimit: nullable(units),
  smsIncluded: units,
  smsLimit: nullable(units),
});
const price = whole(1, 10_000_000_000);
const overage = whole(0, 1_000_000);

const plan = {
  name: bothNames,
  description: bothNames,
  model: oneOf(['fixed', 'per_student']),
  minimumStudents: whole(0, 100_000),
  trialDays: whole(1, 180),
  prices: list(
    record({
      currency,
      monthlyMinor: nullable(price),
      yearlyMinor: nullable(price),
      aiOverageMinor: overage,
      smsOverageMinor: overage,
    }),
    { most: 2, tooMany: 'too_many' },
  ),
  allowance,
  modules,
};

const decision = { ...change, decision: oneOf(['approved', 'rejected']), note: words(500) };

export const platformShapes = {
  tenant: {
    ...sent,
    slug,
    name: bothNames,
    shortName: bothNames,
    address: bothNames,
    campus: bothNames,
    theme,
    defaultLanguage: language,
    timeZone: oneOf(timeZones),
    modules,
    planId: id,
    currency,
    interval,
    administrator: record({ name: bothNames, email: words(120, { required: true }) }),
  },
  configuration: {
    ...change,
    defaultLanguage: language,
    timeZone: oneOf(timeZones),
    theme,
    domain: words(120),
    whiteLabel: flag,
    reason,
  },
  entitlements: { ...change, modules, reason },
  lifecycle: { ...change, to: state, reason },
  dataRequest: {
    ...sent,
    kind: oneOf(['export', 'retention', 'deactivation']),
    requester: words(120, { required: true }),
    reason,
    retentionMonths: nullable(whole(12, 120)),
  },
  decision,
  plan: { ...sent, ...plan },
  planChange: { ...change, ...plan, status: oneOf(['active', 'archived']), reason },
  terms: {
    ...change,
    planId: id,
    currency,
    interval,
    contractPriceMinor: nullable(price),
    discountPercent: whole(0, 100),
    discountUntil: nullable(day),
    autoRenew: flag,
    allowance: nullable(allowance),
    reason,
  },
  renewal: change,
  usage: { ...sent, kind: oneOf(['ai', 'sms']), units: whole(1, 1_000_000) },
  payment: {
    ...change,
    amountMinor: whole(1, 100_000_000_000),
    method: oneOf(['bank', 'card', 'mobile_banking']),
    reference: words(120, { required: true }),
  },
  cancel: { ...change, reason },
  ticket: {
    ...change,
    status: oneOf(['open', 'in_progress', 'waiting', 'resolved', 'closed']),
    priority: oneOf(['low', 'normal', 'high', 'urgent']),
    assigneeId: nullable(id),
    note: words(500),
  },
  incident: {
    ...sent,
    title: words(120, { required: true }),
    impact: oneOf(['degraded', 'outage']),
    serviceIds: list(id, { most: 10, tooMany: 'too_many', unique: true }),
    message: reason,
  },
  incidentUpdate: {
    ...change,
    status: oneOf(['investigating', 'identified', 'monitoring', 'resolved']),
    message: reason,
  },
  operator: {
    ...change,
    permissions: list(oneOf(platformPermissions), { most: 13, tooMany: 'too_many', unique: true }),
    tenantIds: nullable(list(id, { most: 200, tooMany: 'too_many', unique: true })),
    active: flag,
    reason,
  },
} satisfies Record<string, Record<string, Check>>;
