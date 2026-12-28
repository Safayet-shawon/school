'use client';

import { Printer, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { financeService as service } from '@/api/services/finance';
import type { MockScenario, Payment, RefundTreatment } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useCan } from '@/platform/workspace-context';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { PaymentBadge } from '@/shared/finance/badges';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { BackLink, SimulationNote, StudentLine } from '@/shared/finance/parts';
import { PaymentTimeline, ProviderDesk } from '@/shared/finance/payment-parts';
import { useFinanceKeys, usePayment } from '@/shared/finance/queries';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { RadioField, TextAreaField } from '@/shared/forms/fields';
import { text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';

export function PaymentPage({ paymentId }: { paymentId: string }) {
  const t = useTranslations('Finance.payments');
  const common = useTranslations('Common');
  const query = usePayment(paymentId);
  return (
    <>
      <BackLink href="/finance/payments">{t('back')}</BackLink>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(payment) => <Detail payment={payment} />}
      </QueryView>
    </>
  );
}

type Step = { kind: 'submit'; scenario: MockScenario } | { kind: 'check' } | { kind: 'cancel' };

function Detail({ payment }: { payment: Payment }) {
  const t = useTranslations('Finance.payments');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const moment = useMoment();
  const money = useMoney();
  const can = useCan();
  const keys = useFinanceKeys();
  const refusal = useRefusal('Finance.errors');
  const keyFor = useSubmissionKey();
  const change = useChange((step: Step) => {
    const body = {
      version: payment.version,
      submissionKey: keyFor([payment.id, payment.version, step]),
    };
    if (step.kind === 'submit') {
      return service.submitPayment(payment.id, { ...body, scenario: step.scenario });
    }
    return step.kind === 'check'
      ? service.checkPayment(payment.id, body)
      : service.cancelPayment(payment.id, body);
  }, keys.payment(payment.id));
  return (
    <>
      <PageHeader
        title={t('detailTitle', { amount: money(payment.amountMinor) })}
        description={payment.reference}
        action={
          <>
            {payment.refundableMinor > 0 && can('finance.adjust') ? (
              <RefundButton payment={payment} />
            ) : null}
            {payment.receiptId ? (
              <Button asChild size="lg">
                <Link href={`/finance/receipts/${payment.receiptId}`}>
                  <Printer aria-hidden />
                  {t('openReceipt')}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-4">
          {payment.failure ? (
            <Alert live tone="danger" title={words(`failure.${payment.failure}`)} />
          ) : null}
          {can('finance.collect') ? (
            <ProviderDesk
              payment={payment}
              busy={change.isPending}
              problem={change.error ? refusal(change.error) : null}
              onSubmit={(scenario) => change.mutate({ kind: 'submit', scenario })}
              onCheck={() => change.mutate({ kind: 'check' })}
              onCancel={() => change.mutate({ kind: 'cancel' })}
            />
          ) : null}
          <Card>
            <CardHeader title={t('details')} action={<PaymentBadge status={payment.status} />} />
            <div className="px-4 pb-5 md:px-6">
              <StudentLine
                student={payment.student}
                href={`/finance/students/${payment.student.id}`}
              />
              <Facts
                items={[
                  [t('method'), words(`method.${payment.method}`)],
                  [t('channel'), words(`channel.${payment.channel}`)],
                  [t('when'), moment(payment.confirmedAt ?? payment.startedAt)],
                  [t('by'), localized(payment.collectedBy)],
                  ...(payment.payerName ? [[t('payer'), payment.payerName] as const] : []),
                  ...(payment.receiptNumber
                    ? [[t('receipt'), payment.receiptNumber] as const]
                    : []),
                  ...(payment.providerReference
                    ? [[t('transaction'), payment.providerReference] as const]
                    : []),
                  ...(payment.refundedMinor > 0
                    ? [[t('refunded'), money(payment.refundedMinor)] as const]
                    : []),
                ]}
              />
            </div>
          </Card>
          {payment.simulated && payment.status !== 'initiated' && payment.status !== 'pending' ? (
            <SimulationNote />
          ) : null}
        </div>
        <div className="grid gap-4">
          <Card>
            <CardHeader title={t('goesTo')} />
            <ul className="divide-y divide-line">
              {payment.allocations.map((part) => (
                <li key={part.invoiceId}>
                  <Link
                    href={`/finance/invoices/${part.invoiceId}`}
                    className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                  >
                    <span>
                      <span className="block font-semibold">{localized(part.period.name)}</span>
                      <span className="block text-label text-ink-secondary">
                        {part.invoiceNumber}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{money(part.amountMinor)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title={t('history')} />
            <div className="px-4 pb-5 md:px-6">
              <PaymentTimeline payment={payment} />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

interface RefundValues {
  amountMinor: string;
  treatment: RefundTreatment;
  reason: string;
}

const refundSchema = z.object({
  amountMinor: taka(),
  treatment: z.enum(['due_again', 'written_off']),
  reason: text(limits.reason),
});

function RefundButton({ payment }: { payment: Payment }) {
  const t = useTranslations('Finance.refund');
  const words = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const money = useMoney();
  const keyFor = useSubmissionKey();
  const [form, setForm] = useState({ round: 0, open: false });
  const ask = useChange((values: RefundValues) => {
    const facts = {
      paymentId: payment.id,
      amountMinor: parseTaka(values.amountMinor)!,
      treatment: values.treatment,
      reason: values.reason.trim(),
    };
    return service.requestRefund({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <>
      <Button
        size="lg"
        variant="secondary"
        onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
      >
        <RotateCcw aria-hidden />
        {t('ask')}
      </Button>
      {form.round > 0 ? (
        <FormDrawer<RefundValues>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t('title')}
          description={t('body', { amount: money(payment.refundableMinor) })}
          schema={refundSchema}
          submitLabel={t('send')}
          values={{
            amountMinor: plainTaka(payment.refundableMinor),
            treatment: 'due_again',
            reason: '',
          }}
          onSubmit={(values) => ask.mutateAsync(values).then(() => toast.success(t('sent')))}
        >
          <MoneyField name="amountMinor" label={t('amount')} required />
          <RadioField
            name="treatment"
            label={t('treatment')}
            required
            options={(['due_again', 'written_off'] as const).map((value) => ({
              value,
              label: words(`treatment.${value}`),
              hint: words(`treatmentHint.${value}`),
            }))}
          />
          <TextAreaField
            name="reason"
            label={admin('reason')}
            hint={t('reasonHint')}
            required
            most={limits.reason}
          />
        </FormDrawer>
      ) : null}
    </>
  );
}
