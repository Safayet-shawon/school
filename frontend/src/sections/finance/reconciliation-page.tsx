'use client';

import { CircleCheck, FileSearch, Landmark } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { financeService as service } from '@/api/services/finance';
import type { ExceptionAction, FinanceException, Settlement } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { MoneyStep, SimulationNote } from '@/shared/finance/parts';
import { useExceptions, useSettlements } from '@/shared/finance/queries';
import { exceptionKeys, exceptionQueryOf } from '@/shared/finance/query';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { TotalsLine } from './totals-line';

const providers = ['bkash', 'nagad', 'bank'] as const;
const kinds = [
  'missing_confirmation',
  'missing_settlement',
  'duplicate_confirmation',
  'amount_mismatch',
  'unknown_transaction',
] as const;

/** Compares what the school wrote down with what each provider says it paid out. */
export function ReconciliationPage() {
  const t = useTranslations('Finance.reconcile');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <SimulationNote className="mb-4" />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'exceptions', label: t('exceptions'), content: <Exceptions /> },
          { value: 'settlements', label: t('settlements'), content: <Settlements /> },
        ]}
      />
    </>
  );
}

function Exceptions() {
  const t = useTranslations('Finance.reconcile');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const list = useUrlList(exceptionKeys);
  const query = useExceptions(exceptionQueryOf(list.query));
  return (
    <Card>
      <ListToolbar
        filters={[
          {
            key: 'status',
            label: admin('status'),
            all: admin('allStatuses'),
            options: (['open', 'resolved'] as const).map((value) => ({ value, label: t(value) })),
          },
          {
            key: 'kind',
            label: t('kind'),
            all: t('allKinds'),
            options: kinds.map((value) => ({ value, label: t(`kinds.${value}`) })),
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
              icon={CircleCheck}
              title={t('none')}
              description={t('noneBody')}
            />
          ) : (
            <>
              <ul className="divide-y divide-line">
                {data.items.map((row) => (
                  <ExceptionItem key={row.id} row={row} />
                ))}
              </ul>
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </>
          )
        }
      </QueryView>
    </Card>
  );
}

function ExceptionItem({ row }: { row: FinanceException }) {
  const t = useTranslations('Finance.reconcile');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const money = useMoney();
  const moment = useMoment();
  const can = useCan();
  const step = (action: ExceptionAction, main: boolean) => (
    <MoneyStep
      key={action}
      label={t(`actions.${action}`)}
      about={row.paymentReference ?? row.transactionId ?? ''}
      variant={main ? 'primary' : 'secondary'}
      title={t(`actions.${action}`)}
      description={t(`actionBody.${action}`)}
      reason="required"
      facts={[row.id, row.version, action]}
      send={(note, submissionKey) =>
        service.resolveException(row.id, { version: row.version, submissionKey, action, note })
      }
      done={t('resolvedDone')}
    />
  );
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{t(`kinds.${row.kind}`)}</h2>
          <Badge tone={row.status === 'open' ? 'warning' : 'success'}>{t(row.status)}</Badge>
        </div>
        <p className="mt-1 text-label text-ink-secondary">{t(`kindBody.${row.kind}`)}</p>
      </div>
      <div>
        <Facts
          items={[
            [t('provider'), words(`method.${row.provider}`)],
            ...(row.student
              ? [[words('common.student'), localized(row.student.name)] as const]
              : []),
            ...(row.transactionId ? [[t('transaction'), row.transactionId] as const] : []),
            ...(row.expectedMinor === null
              ? []
              : [[t('expected'), money(row.expectedMinor)] as const]),
            ...(row.receivedMinor === null
              ? []
              : [[t('received'), money(row.receivedMinor)] as const]),
            [t('openedAt'), moment(row.openedAt)],
          ]}
        />
        {row.paymentId ? (
          <p className="mt-2">
            <Link
              href={`/finance/payments/${row.paymentId}`}
              className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
            >
              {t('openPayment', { reference: row.paymentReference ?? '' })}
            </Link>
          </p>
        ) : null}
        {row.status === 'resolved' && row.action ? (
          <p className="mt-2 text-label text-ink-secondary">
            {t(`actions.${row.action}`)}
            {row.resolvedBy ? ` · ${localized(row.resolvedBy)}` : ''}
            {row.resolvedAt ? ` · ${moment(row.resolvedAt)}` : ''}
            {row.note ? ` · ${row.note}` : ''}
          </p>
        ) : can('finance.reconcile') ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {row.actions.map((action, index) => step(action, index === 0))}
          </div>
        ) : null}
      </div>
    </li>
  );
}

const resultTone = {
  matched: 'success',
  mismatched: 'danger',
  duplicate: 'warning',
  unconfirmed: 'warning',
  unknown: 'danger',
} as const;

function Settlements() {
  const t = useTranslations('Finance.reconcile');
  const words = useTranslations('Finance');
  const common = useTranslations('Common');
  const can = useCan();
  const [page, setPage] = useState(1);
  const query = useSettlements({ page, pageSize: 10 });
  return (
    <div className="grid gap-4">
      {can('finance.reconcile') ? (
        <Card>
          <CardHeader title={t('fetchTitle')} description={t('fetchBody')} />
          <div className="flex flex-wrap gap-2 px-4 pb-5 md:px-6">
            {providers.map((provider) => {
              const name = words(`method.${provider}`);
              return (
                <MoneyStep
                  key={provider}
                  variant="secondary"
                  label={t('fetch', { provider: name })}
                  icon={<Landmark aria-hidden />}
                  title={t('fetchAsk', { provider: name })}
                  description={t('fetchAskBody')}
                  facts={[provider, query.dataUpdatedAt]}
                  send={(_, submissionKey) => service.settle({ provider, submissionKey })}
                  done={t('fetched')}
                />
              );
            })}
          </div>
        </Card>
      ) : null}
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={4} label={common('loading')} />
          </Card>
        }
      >
        {(data) => (
          <>
            {data.items.length === 0 ? (
              <Card>
                <EmptyList
                  filtered={false}
                  onClear={() => undefined}
                  icon={FileSearch}
                  title={t('noSettlements')}
                  description={t('noSettlementsBody')}
                />
              </Card>
            ) : (
              data.items.map((row) => <Statement key={row.id} row={row} />)
            )}
            <ListPagination pageInfo={data.pageInfo} onPageChange={setPage} />
          </>
        )}
      </QueryView>
    </div>
  );
}

function Statement({ row }: { row: Settlement }) {
  const t = useTranslations('Finance.reconcile');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const moment = useMoment();
  return (
    <Card>
      <CardHeader
        title={`${words(`method.${row.provider}`)} · ${row.number}`}
        description={`${moment(row.at)} · ${localized(row.by)}`}
      />
      <TotalsLine
        items={[
          [t('statement'), money(row.statementMinor)],
          [t('matched'), money(row.matchedMinor)],
          [t('missing'), format.number(row.missing)],
        ]}
      />
      <ul className="divide-y divide-line">
        {row.lines.map((line, index) => (
          <li
            key={index}
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2.5 md:px-6"
          >
            <span className="min-w-0">
              <span className="block font-semibold wrap-anywhere">{line.transactionId}</span>
              <span className="block text-label text-ink-secondary">
                {line.paymentReference ?? t('noPayment')}
              </span>
            </span>
            <span className="flex items-center gap-3">
              <Badge tone={resultTone[line.result]}>{t(`results.${line.result}`)}</Badge>
              <span className="text-right tabular-nums">
                <span className="block font-semibold">{money(line.amountMinor)}</span>
                {line.expectedMinor !== null && line.expectedMinor !== line.amountMinor ? (
                  <span className="block text-caption text-ink-muted">
                    {t('ofExpected', { amount: money(line.expectedMinor) })}
                  </span>
                ) : null}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
