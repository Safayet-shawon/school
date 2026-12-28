'use client';

import { BadgePercent, Check, HandCoins, RotateCcw, Undo2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { financeService as service } from '@/api/services/finance';
import type { Concession, Refund } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { Facts } from '@/shared/forms/facts';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { RequestBadge } from './badges';
import { MoneyStep, StudentLine } from './parts';
import { useConcessions, useRefunds } from './queries';
import { concessionKeys, concessionQueryOf, refundKeys, refundQueryOf } from './query';
import { useMoney } from './use-money';

/**
 * Discounts, scholarships, corrections and refunds. The office asks here, and whoever may
 * approve decides on the same page in their own workspace. Nobody decides about their own.
 */
export function RequestsPage({ approving, action }: { approving?: boolean; action?: ReactNode }) {
  const t = useTranslations('Finance.requests');
  return (
    <>
      <PageHeader
        title={t(approving ? 'approvals' : 'title')}
        description={t(approving ? 'approvalsBody' : 'about')}
        action={action}
      />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'concessions', label: t('concessions'), content: <ConcessionList /> },
          { value: 'refunds', label: t('refunds'), content: <RefundList /> },
        ]}
      />
    </>
  );
}

const loadingRows = (label: string) => <SkeletonRows rows={4} label={label} />;

function ConcessionList() {
  const t = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const list = useUrlList(concessionKeys);
  const query = useConcessions(concessionQueryOf(list.query));
  return (
    <Card>
      <ListToolbar
        filters={[
          {
            key: 'status',
            label: admin('status'),
            all: admin('allStatuses'),
            options: (['requested', 'approved', 'rejected', 'reversed'] as const).map((value) => ({
              value,
              label: t(`requestStatus.${value}`),
            })),
          },
          {
            key: 'kind',
            label: t('requests.kind'),
            all: t('requests.allKinds'),
            options: (['discount', 'scholarship', 'correction'] as const).map((value) => ({
              value,
              label: t(`adjustment.${value}`),
            })),
          },
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      />
      <QueryView query={query} loading={loadingRows(common('loading'))}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={BadgePercent}
              title={t('requests.none')}
              description={t('requests.noneBody')}
            />
          ) : (
            <>
              <ul className="divide-y divide-line">
                {data.items.map((row) => (
                  <ConcessionItem key={row.id} row={row} />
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

/** Who asked, who decided and why. The same lines for a concession and for a refund. */
function RequestFrame({
  row,
  title,
  facts,
  children,
}: {
  row: Concession | Refund;
  title: string;
  facts: readonly (readonly [string, ReactNode])[];
  children: ReactNode;
}) {
  const t = useTranslations('Finance.requests');
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{title}</h2>
          <RequestBadge status={row.status} />
        </div>
        <StudentLine student={row.student} />
        <p className="mt-2 text-label text-ink-secondary">{row.reference}</p>
      </div>
      <div>
        <Facts items={facts} />
        <p className="mt-2 wrap-anywhere">{row.reason}</p>
        <p className="mt-1 text-label text-ink-secondary">
          {t('askedBy', { name: localized(row.requestedBy), when: moment(row.requestedAt) })}
        </p>
        {row.decidedBy && row.decidedAt ? (
          <p className="text-label text-ink-secondary">
            {t('decidedBy', { name: localized(row.decidedBy), when: moment(row.decidedAt) })}
            {row.decisionNote ? ` · ${row.decisionNote}` : ''}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2 empty:hidden">{children}</div>
      </div>
    </li>
  );
}

type DecisionBody = Parameters<typeof service.decideRefund>[1];

function Decision({
  row,
  approveBody,
  send,
}: {
  row: Concession | Refund;
  approveBody: string;
  send: (body: DecisionBody) => Promise<unknown>;
}) {
  const t = useTranslations('Finance.requests');
  const can = useCan();
  if (row.status !== 'requested') return null;
  // The own request waits for somebody else, and the page says so instead of hiding it.
  if (row.own) return <p className="text-label text-ink-secondary">{t('own')}</p>;
  if (!can('finance.approve')) return null;
  const step = (decision: 'approved' | 'rejected') => (note: string, submissionKey: string) =>
    send({ version: row.version, submissionKey, decision, note });
  return (
    <>
      <MoneyStep
        label={t('approve')}
        about={row.reference}
        icon={<Check aria-hidden />}
        title={t('approveTitle', { reference: row.reference })}
        description={approveBody}
        reason="optional"
        facts={[row.id, row.version, 'approved']}
        send={step('approved')}
        done={t('approved')}
      />
      <MoneyStep
        label={t('reject')}
        about={row.reference}
        icon={<X aria-hidden />}
        variant="secondary"
        title={t('rejectTitle', { reference: row.reference })}
        description={t('rejectBody')}
        reason="required"
        facts={[row.id, row.version, 'rejected']}
        send={step('rejected')}
        done={t('rejected')}
      />
    </>
  );
}

function ConcessionItem({ row }: { row: Concession }) {
  const t = useTranslations('Finance');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const can = useCan();
  const size =
    row.percent === null
      ? money(row.amountMinor ?? 0)
      : t('requests.percent', { value: format.number(row.percent) });
  const target =
    row.scope === 'invoice'
      ? (row.invoiceNumber ?? '')
      : [row.category, row.year].map((item) => (item ? localized(item.name) : '')).join(', ');
  return (
    <RequestFrame
      row={row}
      title={t(`adjustment.${row.kind}`)}
      facts={[
        [t('requests.size'), size],
        [t(row.scope === 'invoice' ? 'requests.forInvoice' : 'requests.forCategory'), target],
        ...(row.appliedMinor > 0
          ? [[t('requests.applied'), money(row.appliedMinor)] as const]
          : []),
      ]}
    >
      <Decision
        row={row}
        approveBody={t(
          row.scope === 'invoice' ? 'requests.approveInvoice' : 'requests.approveCategory',
          { size, target },
        )}
        send={(body) => service.decideConcession(row.id, body)}
      />
      {row.status === 'approved' && can('finance.approve') ? (
        <MoneyStep
          label={t('requests.reverse')}
          about={row.reference}
          icon={<Undo2 aria-hidden />}
          variant="secondary"
          tone="danger"
          title={t('requests.reverseTitle', { reference: row.reference })}
          description={t('requests.reverseBody')}
          reason="required"
          facts={[row.id, row.version, 'reversed']}
          send={(reason, submissionKey) =>
            service.reverseConcession(row.id, { version: row.version, submissionKey, reason })
          }
          done={t('requests.reversed')}
        />
      ) : null}
    </RequestFrame>
  );
}

function RefundList() {
  const t = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const list = useUrlList(refundKeys);
  const query = useRefunds(refundQueryOf(list.query));
  return (
    <Card>
      <ListToolbar
        filters={[
          {
            key: 'status',
            label: admin('status'),
            all: admin('allStatuses'),
            options: (['requested', 'approved', 'rejected', 'paid'] as const).map((value) => ({
              value,
              label: t(`requestStatus.${value}`),
            })),
          },
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      />
      <QueryView query={query} loading={loadingRows(common('loading'))}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={RotateCcw}
              title={t('requests.noRefunds')}
              description={t('requests.noRefundsBody')}
            />
          ) : (
            <>
              <ul className="divide-y divide-line">
                {data.items.map((row) => (
                  <RefundItem key={row.id} row={row} />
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

function RefundItem({ row }: { row: Refund }) {
  const t = useTranslations('Finance');
  const localized = useLocalized();
  const moment = useMoment();
  const money = useMoney();
  const can = useCan();
  const amount = money(row.amountMinor);
  return (
    <RequestFrame
      row={row}
      title={t('requests.refundOf', { amount })}
      facts={[
        [t('requests.receipt'), row.receiptNumber],
        [t('requests.method'), t(`method.${row.method}`)],
        [t('requests.afterwards'), t(`treatment.${row.treatment}`)],
        ...(row.paidAt && row.paidBy
          ? [[t('requests.paidOut'), `${moment(row.paidAt)}, ${localized(row.paidBy)}`] as const]
          : []),
      ]}
    >
      <Decision
        row={row}
        approveBody={t('requests.approveRefund', { amount })}
        send={(body) => service.decideRefund(row.id, body)}
      />
      {row.status === 'approved' && can('finance.collect') ? (
        <MoneyStep
          label={t('requests.payOut')}
          about={row.reference}
          icon={<HandCoins aria-hidden />}
          title={t('requests.payOutTitle', { amount })}
          description={t('requests.payOutBody', { method: t(`method.${row.method}`) })}
          facts={[row.id, row.version, 'paid']}
          send={(_, submissionKey) =>
            service.payRefund(row.id, { version: row.version, submissionKey })
          }
          done={t('requests.paidDone')}
        />
      ) : null}
    </RequestFrame>
  );
}
