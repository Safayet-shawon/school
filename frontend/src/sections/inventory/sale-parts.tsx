'use client';

import { CircleCheck, CircleX, Clock3 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { storeService as service } from '@/api/services/inventory';
import type { Sale } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { SimulationNote } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { useMoment } from '@/shared/records/use-moment';
import { PaperLink, Step } from './parts';
import { useInventoryKeys } from './queries';

/** How a sale ended. Only the state the API gives counts, never what the screen hoped for. */
export function SaleResult({ sale, onNext }: { sale: Sale; onNext: () => void }) {
  const t = useTranslations('Inventory.sale');
  const money = useMoney();
  const next = (
    <Button size="lg" onClick={onNext} autoFocus={sale.status !== 'pending'}>
      {t('next')}
    </Button>
  );
  if (sale.status === 'pending') {
    return (
      <div className="mx-auto grid max-w-2xl gap-4">
        <PendingPayment sale={sale} />
      </div>
    );
  }
  if (sale.receiptNumber === null) {
    return (
      <Card className="mx-auto max-w-2xl">
        <StateMessage
          role="alert"
          tone="danger"
          icon={CircleX}
          title={t(sale.status === 'cancelled' ? 'cancelledTitle' : 'failedTitle')}
          description={t('failedBody')}
          action={next}
        />
      </Card>
    );
  }
  return (
    <div className="grid gap-4">
      <div
        role="status"
        className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 print:hidden"
      >
        <p className="flex items-center gap-2 text-heading font-semibold">
          <CircleCheck className="size-6 text-success" aria-hidden />
          {t('paidTitle', { amount: money(sale.totalMinor) })}
        </p>
        {sale.changeMinor ? (
          <p className="text-heading font-semibold">
            {t('giveBack', { amount: money(sale.changeMinor) })}
          </p>
        ) : null}
      </div>
      <SaleReceipt sale={sale} />
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <PrintButton />
        {next}
      </div>
      <p className="text-center print:hidden">
        <PaperLink place="sales" paper={sale}>
          {t('open')}
        </PaperLink>
      </p>
    </div>
  );
}

/** The answer of a payment service is simulated here. Until it comes, nothing is sold. */
export function PendingPayment({ sale }: { sale: Sale }) {
  const t = useTranslations('Inventory.sale');
  const ways = useTranslations('Finance.method');
  const money = useMoney();
  const record = useInventoryKeys().one('sales', sale.id);
  const answer = (outcome: 'paid' | 'declined') => (_: string, submissionKey: string) =>
    service.answerPayment(sale.id, { version: sale.version, submissionKey, outcome });
  return (
    <Card className="grid gap-4 px-4 py-5 md:px-6">
      <div role="status" className="flex items-start gap-3">
        <Clock3 className="mt-0.5 size-6 shrink-0 text-warning" aria-hidden />
        <div>
          <p className="text-heading font-semibold">
            {t('pendingTitle', { method: ways(sale.method), amount: money(sale.totalMinor) })}
          </p>
          <p className="text-ink-secondary">{t('pendingBody')}</p>
        </div>
      </div>
      <SimulationNote />
      <div className="flex flex-wrap gap-2">
        {sale.steps.includes('confirm_payment') ? (
          <>
            <Step
              label={t('paid')}
              title={t('paidAsk', { amount: money(sale.totalMinor) })}
              description={t('paidBody')}
              facts={[sale.id, sale.version, 'paid']}
              send={answer('paid')}
              record={record}
              done={t('paidDone')}
            />
            <Step
              label={t('declined')}
              variant="secondary"
              title={t('declinedAsk')}
              description={t('declinedBody')}
              facts={[sale.id, sale.version, 'declined']}
              send={answer('declined')}
              record={record}
              done={t('declinedDone')}
            />
          </>
        ) : null}
        {sale.steps.includes('cancel') ? (
          <Step
            label={t('cancel')}
            variant="ghost"
            tone="danger"
            title={t('cancelAsk')}
            description={t('declinedBody')}
            facts={[sale.id, sale.version, 'cancel']}
            send={(_, submissionKey) =>
              service.cancelSale(sale.id, { version: sale.version, submissionKey })
            }
            record={record}
            done={t('cancelledDone')}
          />
        ) : null}
      </div>
    </Card>
  );
}

/** As wide as the paper of a receipt printer, about 80 millimetres. */
export function SaleReceipt({ sale }: { sale: Sale }) {
  const t = useTranslations('Inventory.receipt');
  const ways = useTranslations('Finance.method');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const moment = useMoment();
  const { institution } = useWorkspace();
  if (sale.receiptNumber === null || sale.completedAt === null) return null;
  const exact = (minor: number) => money(minor, { exact: true });
  const facts = [
    [t('receipt'), sale.receiptNumber],
    [t('invoice'), sale.number],
    [t('at'), moment(sale.completedAt)],
    [t('cashier'), localized(sale.cashier)],
    ...(sale.student
      ? [[t('student'), `${localized(sale.student.name)}, ${sale.student.institutionalId}`]]
      : sale.customerName
        ? [[t('customer'), sale.customerName]]
        : []),
  ] as [string, string][];
  const sums = [
    ...(sale.discountMinor > 0
      ? [
          [t('gross'), exact(sale.grossMinor)],
          [t('discount'), exact(-sale.discountMinor)],
        ]
      : []),
    [t('total'), exact(sale.totalMinor), true],
    [ways(sale.method), exact(sale.receivedMinor ?? sale.totalMinor)],
    ...(sale.changeMinor !== null ? [[t('change'), exact(sale.changeMinor)]] : []),
    ...(sale.refundedMinor > 0 ? [[t('refunded'), exact(-sale.refundedMinor)]] : []),
  ] as [string, string, boolean?][];
  return (
    <section
      aria-label={t('title')}
      className="mx-auto w-full max-w-80 rounded-card border border-line bg-surface p-4 text-label shadow-card print:m-0 print:border-0 print:p-0 print:shadow-none"
    >
      <header className="border-b border-dashed border-line-strong pb-2 text-center">
        <p className="text-body font-semibold">{localized(institution.name)}</p>
        <p className="text-caption">{localized(institution.address)}</p>
        <p className="mt-1 font-semibold">{t('title')}</p>
      </header>
      <dl className="grid gap-0.5 border-b border-dashed border-line-strong py-2">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd className="text-right wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="grid gap-1.5 border-b border-dashed border-line-strong py-2">
        {sale.lines.map((line) => (
          <li key={line.id}>
            <span className="block font-semibold">{localized(line.item.name)}</span>
            <span className="flex justify-between gap-3 tabular-nums">
              <span>
                {format.number(line.quantity)} × {exact(line.unitPriceMinor)}
              </span>
              <span>{exact(line.quantity * line.unitPriceMinor)}</span>
            </span>
          </li>
        ))}
      </ul>
      <dl className="grid gap-0.5 py-2">
        {sums.map(([label, value, strong]) => (
          <div
            key={label}
            className={
              strong
                ? 'flex justify-between gap-3 text-lead font-semibold'
                : 'flex justify-between gap-3'
            }
          >
            <dt>{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <footer className="border-t border-dashed border-line-strong pt-2 text-center text-caption">
        {sale.method === 'cash' ? null : <p className="font-semibold">{t('simulated')}</p>}
        <p>{t('foot')}</p>
      </footer>
    </section>
  );
}
