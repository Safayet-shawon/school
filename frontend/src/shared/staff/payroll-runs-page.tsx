'use client';

import { Banknote, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useWorkspace } from '@/platform/workspace-context';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { PayrollBadge, SettlementBadge } from './badges';
import { usePayrollRuns } from './queries';
import { runKeys, runQueryOf } from './query';

const statuses = [
  'draft',
  'submitted',
  'returned',
  'approved',
  'published',
  'reversed',
  'cancelled',
] as const;

/** Every payroll. HR prepares here, and leadership opens the same list to approve. */
export function PayrollRunsPage({
  approving,
  action,
}: {
  approving?: boolean;
  action?: ReactNode;
}) {
  const t = useTranslations('Hr.payroll');
  const words = useTranslations('Hr.payrollStatus');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const money = useMoney();
  const monthName = useMonthName();
  const { workspace } = useWorkspace();
  const list = useUrlList(runKeys);
  const query = usePayrollRuns(runQueryOf(list.query));
  return (
    <>
      <PageHeader
        title={t(approving ? 'approvals' : 'title')}
        description={t(approving ? 'approvalsBody' : 'about')}
        action={action}
      />
      <Card>
        <ListToolbar
          filters={[
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: statuses.map((value) => ({ value, label: words(value) })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={Banknote}
                title={t('none')}
                description={t(approving ? 'noneToApprove' : 'noneBody')}
              />
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {data.items.map((run) => (
                    <li key={run.id}>
                      <Link
                        href={`/${workspace.slug}/payroll/${run.id}`}
                        className="flex items-center gap-4 px-4 py-4 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{monthName(run.month)}</span>
                            <PayrollBadge status={run.status} />
                            {run.settlement ? <SettlementBadge status={run.settlement} /> : null}
                          </span>
                          <span className="mt-0.5 block text-label text-ink-secondary">
                            {run.reference} · {t('people', { count: run.employees })} ·{' '}
                            {t('preparedBy', { name: localized(run.preparedBy) })}
                          </span>
                          <span className="mt-1 block font-semibold tabular-nums sm:hidden">
                            {money(run.netMinor)}
                          </span>
                        </span>
                        <span className="text-right max-sm:hidden">
                          <span className="block text-label text-ink-secondary">{t('net')}</span>
                          <span className="block font-semibold tabular-nums">
                            {money(run.netMinor)}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
