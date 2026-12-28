'use client';

import { Wallet } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Payment } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';
import { PaymentBadge } from '@/shared/finance/badges';
import { StudentLine } from '@/shared/finance/parts';
import { useFinanceOptions, usePayments } from '@/shared/finance/queries';
import { paymentKeys, paymentQueryOf } from '@/shared/finance/query';
import { useMoney } from '@/shared/finance/use-money';
import { useScopeFilters } from '@/shared/finance/use-scope-filters';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { ExportButton } from './export-button';
import { TotalsLine } from './totals-line';

export function PaymentsPage() {
  const t = useTranslations('Finance.payments');
  const words = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const money = useMoney();
  const moment = useMoment();
  const list = useUrlList(paymentKeys);
  const query = usePayments(paymentQueryOf(list.query));
  const scope = useScopeFilters(useFinanceOptions().data, list.values);
  const columns: Column<Payment>[] = [
    {
      key: 'student',
      header: words('common.student'),
      role: 'lead',
      cell: (row) => <StudentLine student={row.student} />,
    },
    {
      key: 'number',
      header: t('receipt'),
      cell: (row) => (
        <div className="whitespace-nowrap">
          <span className="block">{row.receiptNumber ?? t('noReceipt')}</span>
          <span className="block text-label text-ink-secondary">{row.reference}</span>
        </div>
      ),
    },
    {
      key: 'method',
      header: t('method'),
      cell: (row) => (
        <div>
          <span className="flex flex-wrap items-center gap-1.5 max-md:justify-end">
            {words(`method.${row.method}`)}
            {row.simulated ? <Badge tone="warning">{words('pay.simulated')}</Badge> : null}
          </span>
          <span className="block text-label text-ink-secondary">
            {moment(row.confirmedAt ?? row.startedAt)}
          </span>
        </div>
      ),
    },
    {
      key: 'amount',
      header: t('amount'),
      align: 'end',
      // The longest status takes as much room as two columns, so it stands here and may wrap.
      cell: (row) => (
        <div>
          <span className="block font-semibold">{money(row.amountMinor)}</span>
          <PaymentBadge
            status={row.status}
            className="mt-1 text-left whitespace-normal [&_svg]:shrink-0"
          />
        </div>
      ),
    },
    {
      key: 'open',
      header: words('common.action'),
      role: 'action',
      align: 'end',
      cell: (row) => (
        <Button asChild size="sm" variant="secondary" className="max-md:w-full">
          <Link href={`/finance/payments/${row.id}`}>
            {words('common.open')}
            <span className="sr-only">: {row.reference}</span>
          </Link>
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <Card>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: (['initiated', 'pending', 'confirmed', 'failed', 'refunded'] as const).map(
                (value) => ({ value, label: words(`paymentStatus.${value}`) }),
              ),
            },
            {
              key: 'method',
              label: t('method'),
              all: t('allMethods'),
              options: (['cash', 'bkash', 'nagad', 'bank'] as const).map((value) => ({
                value,
                label: words(`method.${value}`),
              })),
            },
            {
              key: 'channel',
              label: t('channel'),
              all: t('allChannels'),
              options: (['desk', 'online'] as const).map((value) => ({
                value,
                label: words(`channel.${value}`),
              })),
              later: true,
            },
            { key: 'from', label: words('common.from'), kind: 'day', later: true },
            { key: 'to', label: words('common.to'), kind: 'day', later: true },
            ...scope.map((filter) => ({ ...filter, later: true })),
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        >
          <ExportButton report="payments" query={list.query} />
        </ListToolbar>
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={Wallet}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <TotalsLine
                  items={[
                    [t('confirmed'), money(data.totals.confirmedMinor)],
                    [t('refunded'), money(data.totals.refundedMinor)],
                    [t('net'), money(data.totals.netMinor)],
                  ]}
                />
                <DataTable
                  caption={t('title')}
                  columns={columns}
                  rows={data.items}
                  getKey={(row) => row.id}
                />
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
