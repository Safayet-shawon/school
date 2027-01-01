'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  Clock,
  UserRoundCheck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import type {
  AssetCondition,
  AssetCustody,
  AssetDisposalStatus,
  AssetEvent,
  AssetMaintenanceStatus,
  AssetPlace,
  AssetRef,
  AssetStatus,
  AssetVerificationStatus,
  PageInfo,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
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

/** The same pages stand in several workspaces, so a link always stays in the present one. */
export function useAssetPath() {
  const { workspace } = useWorkspace();
  return (path = '') => `/${workspace.slug}/assets${path}`;
}

type Look = { tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger'; icon: LucideIcon };
const statusLooks: Record<AssetStatus, Look> = {
  in_use: { tone: 'info', icon: UserRoundCheck },
  available: { tone: 'success', icon: CircleCheck },
  maintenance: { tone: 'warning', icon: Wrench },
  damaged: { tone: 'danger', icon: CircleAlert },
  missing: { tone: 'danger', icon: CircleHelp },
  disposed: { tone: 'neutral', icon: Ban },
};
export function AssetStatusBadge({ status }: { status: AssetStatus }) {
  return <Badge {...statusLooks[status]}>{useTranslations('Assets.status')(status)}</Badge>;
}

const workLooks: Record<AssetMaintenanceStatus, Look> = {
  scheduled: { tone: 'info', icon: Clock },
  reported: { tone: 'warning', icon: CircleAlert },
  in_progress: { tone: 'warning', icon: Wrench },
  completed: { tone: 'success', icon: CircleCheck },
  cancelled: { tone: 'neutral', icon: Ban },
};
export function WorkBadge({ status }: { status: AssetMaintenanceStatus }) {
  return <Badge {...workLooks[status]}>{useTranslations('Assets.work.status')(status)}</Badge>;
}

const checkLooks: Record<AssetVerificationStatus, Look> = {
  open: { tone: 'info', icon: CircleDashed },
  review: { tone: 'warning', icon: Clock },
  closed: { tone: 'success', icon: CircleCheck },
  cancelled: { tone: 'neutral', icon: Ban },
};
export function CheckBadge({ status }: { status: AssetVerificationStatus }) {
  return <Badge {...checkLooks[status]}>{useTranslations('Assets.check.status')(status)}</Badge>;
}

const disposalLooks: Record<AssetDisposalStatus, Look> = {
  requested: { tone: 'warning', icon: Clock },
  approved: { tone: 'info', icon: CircleCheck },
  rejected: { tone: 'danger', icon: CircleAlert },
  cancelled: { tone: 'neutral', icon: Ban },
  completed: { tone: 'success', icon: CircleCheck },
};
export function DisposalBadge({ status }: { status: AssetDisposalStatus }) {
  return (
    <Badge {...disposalLooks[status]}>{useTranslations('Assets.disposal.status')(status)}</Badge>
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

/** The name leads to the record. The tag stands below, because that is what the label shows. */
export function AssetName({ asset, children }: { asset: AssetRef; children?: ReactNode }) {
  const localized = useLocalized();
  const path = useAssetPath();
  return (
    <span className="block min-w-0">
      <Link
        href={path(`/register/${asset.id}`)}
        className="inline-flex min-h-11 items-center font-semibold hover:text-primary hover:underline md:min-h-0"
      >
        {localized(asset.name)}
      </Link>
      <span className="block text-label text-ink-secondary">
        {asset.tag}
        {children}
      </span>
    </span>
  );
}

/** "Main campus, Physics laboratory, Shelf 2" */
export function usePlaceName() {
  const localized = useLocalized();
  return ({ campus, room, place }: AssetPlace) =>
    [localized(campus.name), room ? localized(room.name) : '', place].filter(Boolean).join(', ');
}

export function useCustodianName() {
  const localized = useLocalized();
  const departments = useTranslations('Assets.department');
  return ({ person, department }: AssetCustody) =>
    department ? departments(department) : person ? localized(person.name) : '';
}

const departmentKeys = [
  'administration',
  'academic',
  'science',
  'ict',
  'sports',
  'examinations',
  'accounts',
  'shop',
] as const;
const conditionKeys: readonly AssetCondition[] = ['new', 'good', 'fair', 'poor', 'damaged'];

/** The short lists that several forms and filters offer, in words. */
export function useAssetChoices() {
  const departments = useTranslations('Assets.department');
  const conditions = useTranslations('Assets.condition');
  const statuses = useTranslations('Assets.status');
  return {
    departments: departmentKeys.map((value) => ({ value, label: departments(value) })),
    conditions: conditionKeys.map((value) => ({ value, label: conditions(value) })),
    statuses: (Object.keys(statusLooks) as AssetStatus[]).map((value) => ({
      value,
      label: statuses(value),
    })),
  };
}

/** One step: it says what will happen, asks once more, and reports back. */
export function Step<T>(props: Omit<ComponentProps<typeof MoneyStep<T>>, 'errors'>) {
  return <MoneyStep errors="Assets.errors" {...props} />;
}

const good = ['recovered', 'maintenance_completed', 'verified', 'acknowledged'];
const bad = ['damaged', 'missing', 'fault_reported', 'disposal_rejected', 'disposed'];

/** What happened, one after the other, on a line. */
export function EventLine({
  events,
  label,
  named,
}: {
  events: readonly AssetEvent[];
  label: string;
  /** Says of which asset, where the events of several stand together. */
  named?: boolean;
}) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <ol aria-label={label} className="px-4 pb-5 md:px-6">
      {events.map((row, index) => {
        const { from, to } = row;
        const change =
          from && to
            ? t('history.change', { from: localized(from), to: localized(to) })
            : localized(to ?? from ?? { en: '', bn: '' });
        return (
          <li key={row.id} className="relative flex gap-3 pb-4 last:pb-0">
            {index < events.length - 1 ? (
              <span className="absolute top-4 bottom-0 left-[5px] w-0.5 bg-line" aria-hidden />
            ) : null}
            <span
              className={cn(
                'mt-1.5 size-3 shrink-0 rounded-full bg-primary',
                good.includes(row.kind) && 'bg-success',
                bad.includes(row.kind) && 'bg-danger',
              )}
              aria-hidden
            />
            <div className="min-w-0 wrap-anywhere">
              <p className="font-semibold">{t(`event.${row.kind}`)}</p>
              {named ? <AssetName asset={row.asset} /> : null}
              {change ? <p className="text-label">{change}</p> : null}
              {row.note ? <p className="text-label">{row.note}</p> : null}
              <p className="text-label text-ink-secondary">
                {moment(row.at)} · {localized(row.by.name)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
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
  /** For a page that draws all its rows together. */
  whole?: (rows: Row[]) => ReactNode;
}

/** Search, filters, rows and pages. Every list of this area works the same way. */
export function ListCard<Row>({
  title,
  list,
  query,
  search,
  filters,
  empty,
  columns = [],
  getKey,
  entry,
  whole,
}: ListCardProps<Row>) {
  const common = useTranslations('Common');
  return (
    <Card>
      {search || filters ? (
        <ListToolbar
          search={
            search ? { value: list.search, onChange: list.setSearch, label: search } : undefined
          }
          filters={filters}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
      ) : null}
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
              {whole ? (
                whole(data.items)
              ) : entry ? (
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
