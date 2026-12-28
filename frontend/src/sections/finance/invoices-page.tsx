'use client';

import { FilePlus2, Layers, ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { InvoiceSummary } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan } from '@/platform/workspace-context';
import { InvoiceBadge } from '@/shared/finance/badges';
import { StudentLine } from '@/shared/finance/parts';
import { useFinanceOptions, useInvoices } from '@/shared/finance/queries';
import { invoiceKeys, invoiceQueryOf } from '@/shared/finance/query';
import { useMoney } from '@/shared/finance/use-money';
import { useScopeFilters } from '@/shared/finance/use-scope-filters';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { ExportButton } from './export-button';
import { TotalsLine } from './totals-line';

const states = ['open', 'unpaid', 'partially_paid', 'overdue', 'paid', 'cancelled'] as const;

export function InvoicesPage() {
  const t = useTranslations('Finance.invoices');
  const words = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const can = useCan();
  const list = useUrlList(invoiceKeys);
  const query = useInvoices(invoiceQueryOf(list.query));
  const scope = useScopeFilters(useFinanceOptions().data, list.values);
  const columns: Column<InvoiceSummary>[] = [
    {
      key: 'student',
      header: words('common.student'),
      role: 'lead',
      cell: (row) => <StudentLine student={row.student} />,
    },
    {
      key: 'invoice',
      header: t('invoice'),
      cell: (row) => (
        <div>
          <span className="block">
            {row.categories.map(({ name }) => localized(name)).join(', ')},{' '}
            {localized(row.period.name)}
          </span>
          <span className="block text-label text-ink-secondary">{row.number}</span>
        </div>
      ),
    },
    { key: 'dueOn', header: t('dueOn'), cell: (row) => dates.date(row.dueOn) },
    { key: 'billed', header: t('billed'), align: 'end', cell: (row) => money(row.billedMinor) },
    {
      key: 'due',
      header: t('due'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{money(row.dueMinor)}</span>,
    },
    { key: 'status', header: admin('status'), cell: (row) => <InvoiceBadge status={row.status} /> },
    {
      key: 'open',
      header: words('common.action'),
      role: 'action',
      align: 'end',
      cell: (row) => (
        <Button asChild size="sm" variant="secondary" className="max-md:w-full">
          <Link href={`/finance/invoices/${row.id}`}>
            {words('common.open')}
            <span className="sr-only">: {row.number}</span>
          </Link>
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          can('finance.bill') ? (
            <>
              <Button asChild size="lg" variant="secondary" className="max-sm:w-full">
                <Link href="/finance/invoices/new">
                  <FilePlus2 aria-hidden />
                  {t('one')}
                </Link>
              </Button>
              <Button asChild size="lg" className="max-sm:w-full">
                <Link href="/finance/invoices/batch">
                  <Layers aria-hidden />
                  {t('many')}
                </Link>
              </Button>
            </>
          ) : null
        }
      />
      <Card>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: states.map((value) => ({
                value,
                label: value === 'open' ? t('stillOpen') : words(`invoiceStatus.${value}`),
              })),
            },
            ...scope,
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        >
          <ExportButton report="invoices" query={list.query} />
        </ListToolbar>
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={ReceiptText}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <TotalsLine
                  items={[
                    [t('billed'), money(data.totals.billedMinor)],
                    [t('paid'), money(data.totals.paidMinor)],
                    [t('due'), money(data.totals.dueMinor)],
                    [t('overdue'), money(data.totals.overdueMinor)],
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
