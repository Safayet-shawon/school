'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import {
  Archive,
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CirclePause,
  Clock,
  FlaskConical,
  Hourglass,
  type LucideIcon,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, type ComponentProps, type ReactNode } from 'react';
import type {
  Language,
  LocalizedText,
  PageInfo,
  PlatformAuditEntry,
  PlatformChange,
  PlatformCurrency,
  PlatformInvoiceStatus,
  PlatformMeter,
  PlatformPermission,
  PlatformRequestStatus,
  PlatformServiceState,
  PlatformSubscriptionStatus,
  PlatformTenantRef,
  PlatformTenantState,
  PlatformTicketPriority,
  PlatformTicketStatus,
  WorkspaceId,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { canOnPlatform } from '@/platform/access/permissions';
import { formatPlatformMoney } from '@/platform/saas/money';
import { useWorkspace } from '@/platform/workspace-context';
import { MoneyStep } from '@/shared/finance/parts';
import {
  EmptyList,
  ListPagination,
  ListToolbar,
  type ListFilterDefinition,
} from '@/shared/records/list-tools';
import { useMoment } from '@/shared/records/use-moment';
import type { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { usePlatformOptions } from './queries';

/** Decides what to show an operator. The API decides what is allowed. */
export function useMay() {
  const { session } = useWorkspace();
  return (permission: PlatformPermission) => canOnPlatform(session, permission);
}

export function usePlatformMoney() {
  const language = useLocale() as Language;
  return useCallback(
    (minor: number, currency: PlatformCurrency) => formatPlatformMoney(minor, currency, language),
    [language],
  );
}

/** The modules of the product carry the names of its workspaces. */
export function useModuleNames() {
  const names = useTranslations('WorkspaceNames');
  return (id: WorkspaceId) => names(id);
}

export function useDay() {
  const format = useFormat();
  return (value: string) => format.dateTime(new Date(`${value}T12:00:00+06:00`), 'date');
}

/** "platform.billing.view" as a key of the translations, where a dot means a level. */
export const permissionKey = (permission: PlatformPermission) =>
  permission.slice('platform.'.length).replace('.', '_') as 'billing_view';

type Look = { tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger'; icon: LucideIcon };

const stateLooks: Record<PlatformTenantState, Look> = {
  trial: { tone: 'info', icon: Hourglass },
  active: { tone: 'success', icon: CircleCheck },
  suspended: { tone: 'warning', icon: CirclePause },
  archived: { tone: 'neutral', icon: Archive },
};
export function StateBadge({ state }: { state: PlatformTenantState }) {
  return <Badge {...stateLooks[state]}>{useTranslations('Platform.state')(state)}</Badge>;
}

const subscriptionLooks: Record<PlatformSubscriptionStatus, Look> = {
  trialing: { tone: 'info', icon: Hourglass },
  active: { tone: 'success', icon: CircleCheck },
  past_due: { tone: 'danger', icon: CircleAlert },
  paused: { tone: 'warning', icon: CirclePause },
  ended: { tone: 'neutral', icon: Archive },
};
export function SubscriptionBadge({ status }: { status: PlatformSubscriptionStatus }) {
  return (
    <Badge {...subscriptionLooks[status]}>
      {useTranslations('Platform.subscriptionStatus')(status)}
    </Badge>
  );
}

const invoiceLooks: Record<PlatformInvoiceStatus, Look> = {
  open: { tone: 'info', icon: Clock },
  overdue: { tone: 'danger', icon: CircleAlert },
  paid: { tone: 'success', icon: CircleCheck },
  void: { tone: 'neutral', icon: Ban },
};
export function InvoiceBadge({ status }: { status: PlatformInvoiceStatus }) {
  return (
    <Badge {...invoiceLooks[status]}>{useTranslations('Platform.invoiceStatus')(status)}</Badge>
  );
}

const requestLooks: Record<PlatformRequestStatus, Look> = {
  pending: { tone: 'warning', icon: Clock },
  approved: { tone: 'success', icon: CircleCheck },
  rejected: { tone: 'danger', icon: Ban },
};
export function RequestBadge({ status }: { status: PlatformRequestStatus }) {
  return (
    <Badge {...requestLooks[status]}>{useTranslations('Platform.requestStatus')(status)}</Badge>
  );
}

const ticketLooks: Record<PlatformTicketStatus, Look> = {
  open: { tone: 'warning', icon: CircleDashed },
  in_progress: { tone: 'info', icon: Clock },
  waiting: { tone: 'neutral', icon: Hourglass },
  resolved: { tone: 'success', icon: CircleCheck },
  closed: { tone: 'neutral', icon: Archive },
};
export function TicketBadge({ status }: { status: PlatformTicketStatus }) {
  return <Badge {...ticketLooks[status]}>{useTranslations('Platform.ticketStatus')(status)}</Badge>;
}

const priorityTones = {
  low: 'neutral',
  normal: 'neutral',
  high: 'warning',
  urgent: 'danger',
} as const;
export function PriorityBadge({ priority }: { priority: PlatformTicketPriority }) {
  return (
    <Badge tone={priorityTones[priority]}>{useTranslations('Platform.priority')(priority)}</Badge>
  );
}

const serviceLooks: Record<PlatformServiceState, Look> = {
  operational: { tone: 'success', icon: CircleCheck },
  degraded: { tone: 'warning', icon: CircleAlert },
  outage: { tone: 'danger', icon: Ban },
};
export function ServiceBadge({ state }: { state: PlatformServiceState }) {
  return <Badge {...serviceLooks[state]}>{useTranslations('Platform.serviceState')(state)}</Badge>;
}

/** Stands on every page with money or usage, so nobody takes the figures for real ones. */
export function InventedNote({ className }: { className?: string }) {
  const t = useTranslations('Platform.common');
  return (
    <p
      role="note"
      className={cn('flex items-start gap-2 text-label text-ink-secondary', className)}
    >
      <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      {t('invented')}
    </p>
  );
}

export function LoadingCard({ rows = 6 }: { rows?: number }) {
  const common = useTranslations('Common');
  return (
    <Card>
      <SkeletonRows rows={rows} label={common('loading')} />
    </Card>
  );
}

/** A link on its own line, tall enough for a thumb. */
export function RowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center font-semibold wrap-anywhere hover:text-primary hover:underline md:min-h-0"
    >
      {children}
    </Link>
  );
}

export function TenantLink({ tenant, below }: { tenant: PlatformTenantRef; below?: ReactNode }) {
  const localized = useLocalized();
  const may = useMay();
  const name = localized(tenant.name);
  return (
    <span className="block min-w-0">
      {may('platform.institutions.view') ? (
        <RowLink href={`/platform/tenants/${tenant.id}`}>{name}</RowLink>
      ) : (
        <span className="font-semibold">{name}</span>
      )}
      {below ? <span className="block text-label text-ink-secondary">{below}</span> : null}
    </span>
  );
}

/** One step: it says what will happen, asks once more, and reports back. */
export function Step<T>(props: Omit<ComponentProps<typeof MoneyStep<T>>, 'errors'>) {
  return <MoneyStep errors="Platform.errors" {...props} />;
}

const meterFill: Record<PlatformMeter['state'], string> = {
  normal: 'bg-data-1',
  near: 'bg-warning',
  over: 'bg-warning',
  blocked: 'bg-danger',
};

/** How much of an allowance is used. The words say the same as the bar. */
export function Meter({ meter }: { meter: PlatformMeter }) {
  const t = useTranslations('Platform.usage');
  const format = useFormat();
  const most = Math.max(meter.limit ?? 0, meter.included, meter.used, 1);
  const share = (value: number) => `${Math.min(100, (value / most) * 100)}%`;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-semibold">{t(meter.kind)}</p>
        <p
          className={cn(
            'text-label',
            meter.state === 'normal' ? 'text-ink-secondary' : 'font-semibold',
            meter.state === 'blocked' && 'text-danger',
          )}
        >
          {t(`meter.${meter.state}`)}
        </p>
      </div>
      <div className="relative my-2 h-2.5 rounded-full bg-sunken" aria-hidden>
        <span
          className={cn('absolute inset-y-0 left-0 rounded-full', meterFill[meter.state])}
          style={{ width: share(meter.used) }}
        />
        <span
          className="absolute -inset-y-1 w-0.5 bg-ink-secondary"
          style={{ left: share(meter.included) }}
        />
      </div>
      <p className="text-label text-ink-secondary">
        {t('of', { used: format.number(meter.used), included: format.number(meter.included) })}
        {' · '}
        {meter.limit === null ? t('noLimit') : t('limit', { limit: format.number(meter.limit) })}
      </p>
    </div>
  );
}

/** Turns what the log wrote down into words, as far as a word exists for it. */
function useChangeText() {
  const fields = useTranslations('Platform.field');
  const values = useTranslations('Platform.value');
  const rights = useTranslations('Platform.permission');
  const modules = useTranslations('WorkspaceNames');
  const t = useTranslations('Platform.audit');
  const format = useFormat();
  const localized = useLocalized();
  const options = usePlatformOptions().data;
  const known = [...(options?.plans ?? []), ...(options?.tenants ?? [])];
  const named = (id: string) => {
    const found = known.find((item) => item.id === id);
    return found ? localized(found.name) : undefined;
  };
  const each = (value: string, word: (item: string) => string) =>
    value.split(', ').map(word).join(', ');
  const word = (field: string, value: string) => {
    if (!value) return t('nothing');
    if (field === 'modules') {
      return each(value, (id) => (modules.has(id as 'hr') ? modules(id as 'hr') : id));
    }
    if (field === 'permissions') {
      return each(value, (id) => {
        const key = permissionKey(id as PlatformPermission);
        return rights.has(key) ? rights(key) : id;
      });
    }
    if (field === 'planId' || field === 'tenants') {
      return each(value, (id) => named(id) ?? (id === 'all' ? values('all') : id));
    }
    if (field.endsWith('Minor')) return format.number(Number(value) / 100);
    if (/^\d+$/.test(value)) return format.number(Number(value));
    return values.has(value as 'true') ? values(value as 'true') : value;
  };
  return ({ field, before, after }: PlatformChange) => ({
    field: fields.has(field as 'state') ? fields(field as 'state') : field,
    before: word(field, before),
    after: word(field, after),
  });
}

/** Whole groups of figures. That they changed is enough here: the record itself shows them. */
const groups = ['prices', 'allowance', 'theme', 'name', 'description'];

/** Field by field, what it was and what it is. */
export function Changes({ changes }: { changes: readonly PlatformChange[] }) {
  const t = useTranslations('Platform.audit');
  const text = useChangeText();
  if (changes.length === 0) return null;
  return (
    <ul className="mt-1 grid gap-0.5 text-label">
      {changes.map((change) => {
        const { field, before, after } = text(change);
        return (
          <li key={change.field} className="wrap-anywhere">
            <span className="text-ink-secondary">{field}:</span>{' '}
            {groups.includes(change.field)
              ? t('changed')
              : change.before
                ? t('fromTo', { before, after })
                : after}
          </li>
        );
      })}
    </ul>
  );
}

interface LineEntry {
  id: string;
  title: ReactNode;
  body?: ReactNode;
  at: string;
  by: LocalizedText | null;
}

/** What happened, one after the other, the latest first. */
export function TimeLine({ label, entries }: { label: string; entries: readonly LineEntry[] }) {
  const localized = useLocalized();
  const moment = useMoment();
  const t = useTranslations('Platform.common');
  return (
    <ol aria-label={label} className="px-4 pb-5 md:px-6">
      {entries.map((entry, index) => (
        <li key={entry.id} className="relative flex gap-3 pb-5 last:pb-0">
          {index < entries.length - 1 ? (
            <span className="absolute top-4 bottom-0 left-[5px] w-0.5 bg-line" aria-hidden />
          ) : null}
          <span className="mt-1.5 size-3 shrink-0 rounded-full bg-primary" aria-hidden />
          <div className="min-w-0 wrap-anywhere">
            <div className="font-semibold">{entry.title}</div>
            {entry.body}
            <p className="text-label text-ink-secondary">
              {moment(entry.at)} · {entry.by ? localized(entry.by) : t('institutionSide')}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Entries of the audit log that belong to one record. */
export function HistoryLine({ entries }: { entries: readonly PlatformAuditEntry[] }) {
  const t = useTranslations('Platform.audit');
  const localized = useLocalized();
  if (entries.length === 0) {
    return <p className="px-4 pb-5 text-label text-ink-secondary md:px-6">{t('none')}</p>;
  }
  return (
    <TimeLine
      label={t('history')}
      entries={entries.map((entry) => ({
        id: entry.id,
        at: entry.at,
        by: entry.operator.name,
        title: t('line', {
          resource: t(`resource.${entry.resource}`),
          action: t(`action.${entry.action}`),
        }),
        body: (
          <>
            {['invoice', 'data_request', 'ticket'].includes(entry.resource) ? (
              <p className="text-label">{localized(entry.resourceName)}</p>
            ) : null}
            <Changes changes={entry.changes} />
            {entry.reason ? <p className="text-label">“{entry.reason}”</p> : null}
          </>
        ),
      }))}
    />
  );
}

interface ListCardProps<Row> {
  title: string;
  list: ReturnType<typeof useUrlList>;
  query: UseQueryResult<{ items: Row[]; pageInfo: PageInfo }>;
  search?: string;
  filters?: readonly ListFilterDefinition[];
  empty: { icon: LucideIcon; title: string; body: string; action?: ReactNode };
  columns?: readonly Column<Row>[];
  getKey: (row: Row) => string;
  /** For records that read better as an entry of their own than as one line of a table. */
  entry?: (row: Row) => ReactNode;
}

/** Search, filters, rows and pages. Every list of the control plane works the same way. */
export function ListCard<Row>(props: ListCardProps<Row>) {
  const { title, list, query, search, filters, empty, columns = [], getKey, entry } = props;
  const common = useTranslations('Common');
  return (
    <Card>
      <ListToolbar
        search={
          search ? { value: list.search, onChange: list.setSearch, label: search } : undefined
        }
        filters={filters}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      />
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={empty.icon}
              title={empty.title}
              description={empty.body}
              action={empty.action}
            />
          ) : (
            <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
              {entry ? (
                <ul aria-label={title} className="divide-y divide-line">
                  {data.items.map((row) => (
                    <li key={getKey(row)} className="px-4 py-4 md:px-6">
                      {entry(row)}
                    </li>
                  ))}
                </ul>
              ) : (
                <DataTable caption={title} columns={columns} rows={data.items} getKey={getKey} />
              )}
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </div>
          )
        }
      </QueryView>
    </Card>
  );
}
