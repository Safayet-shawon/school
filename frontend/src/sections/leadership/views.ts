import type {
  ApprovalCentreItem,
  ApprovalDomain,
  ApprovalState,
  LeadershipArea,
  LeadershipPeriod,
  Permission,
  Session,
} from '@/api/types';
import type { ApprovalCentreQuery, LeadershipQuery } from '@/api/services/leadership';
import { can, canEverywhere } from '@/platform/access/permissions';
import { isCalendarDay } from '@/shared/calendar-day';
import { daysBetween } from '@/shared/school-time';
import { firstPage } from '@/shared/records/first-view';

/** What each page keeps in its address. The page and the server read the same keys. */
export const overviewKeys = ['period', 'from', 'to', 'sectionId'] as const;
export const reportKeys = ['area', ...overviewKeys] as const;
export const approvalKeys = ['state', 'domain'] as const;
export const noticeKeys = ['stage', 'audience'] as const;
export const deliveryKeys = ['status', 'channel', 'source', 'sourceId'] as const;

export const areas = [
  'academic',
  'attendance',
  'discipline',
  'finance',
  'inventory',
  'staff',
] as const satisfies readonly LeadershipArea[];
export const periods = [
  'day',
  'week',
  'month',
  'custom',
] as const satisfies readonly LeadershipPeriod[];
export const states = [
  'pending',
  'approved',
  'rejected',
] as const satisfies readonly ApprovalState[];
export const domains = [
  'general',
  'examinations',
  'discipline',
  'attendance',
  'procurement',
  'finance',
  'payroll',
  'staff',
  'assets',
  'notices',
] as const satisfies readonly ApprovalDomain[];

/** The same limit as the API has. A longer time would be counted from too many registers. */
export const mostDays = 186;

/** The filters as they stand in an address. Some are only read on the server, so none is sure. */
type Values = Record<string, unknown>;
const known = <T extends string>(list: readonly T[], value: unknown) =>
  list.find((item) => item === value);

const sectionAreas: Partial<Record<LeadershipArea, Permission>> = {
  academic: 'results.view',
  attendance: 'attendance.report',
  discipline: 'discipline.manage',
};
const schoolAreas: Partial<Record<LeadershipArea, Permission>> = {
  finance: 'finance.view',
  inventory: 'inventory.view',
  staff: 'staff_attendance.view',
};

/** The reports to offer. The API checks the same rights again, place by place. */
export const areasOf = (session: Session) =>
  areas.filter((area) => {
    const own = sectionAreas[area];
    return own
      ? can(session, own)
      : canEverywhere(session, 'leadership.view') && canEverywhere(session, schoolAreas[area]!);
  });

export const areaFrom = (values: Values) => known(areas, values.area);

/** What an address asks for. An address somebody typed may hold anything, so that is dropped. */
export function periodFrom(values: Values): LeadershipQuery {
  const period = known(periods, values.period) ?? 'month';
  const [from, to, sectionId] = [values.from, values.to, values.sectionId].map((value) =>
    typeof value === 'string' ? value : undefined,
  );
  return {
    period,
    ...(from ? { from } : {}),
    ...(period === 'custom' && to ? { to } : {}),
    ...(sectionId ? { sectionId } : {}),
  };
}

/** Whether the chosen days can be counted. Asking for others would only bring back a refusal. */
export function isCountable({ period, from, to }: LeadershipQuery) {
  if (from && !isCalendarDay(from)) return false;
  if (period !== 'custom') return true;
  return Boolean(
    from && to && isCalendarDay(to) && from <= to && daysBetween(from, to).length <= mostDays,
  );
}

export const approvalsFrom = (values: Values) =>
  ({
    ...firstPage({ q: typeof values.q === 'string' ? values.q : undefined }),
    page: typeof values.page === 'number' ? values.page : 1,
    state: known(states, values.state) ?? 'pending',
    ...(known(domains, values.domain) ? { domain: known(domains, values.domain) } : {}),
  }) satisfies ApprovalCentreQuery;

export const approvalId = ({ kind, id }: Pick<ApprovalCentreItem, 'kind' | 'id'>) =>
  `${kind}:${id}`;
