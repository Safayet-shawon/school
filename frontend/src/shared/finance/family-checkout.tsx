'use client';

import { CircleCheck, Wallet } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { familyFeesService as service } from '@/api/services/finance';
import type { FamilyFees, MockScenario, Payment, PaymentProvider } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useQueryKeys } from '@/platform/workspace-context';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { Facts } from '@/shared/forms/facts';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { PaymentBadge } from './badges';
import { feesPath } from './fee-summary';
import { AllocationList, chosenTotal, InvoiceChoice, openOf, planOf } from './invoice-choice';
import { BackLink, SimulationNote } from './parts';
import { PaymentTimeline, ProviderDesk } from './payment-parts';
import { useChildPayment, useFamilyChange, useFamilyFees } from './queries';
import { useMoney } from './use-money';

const providers = ['bkash', 'nagad', 'bank'] as const;

/** A guardian chooses invoices, an amount and a simulated provider for one linked child. */
export function FamilyCheckoutPage({ studentId }: { studentId: string }) {
  const t = useTranslations('Finance.family');
  const common = useTranslations('Common');
  const query = useFamilyFees(studentId);
  return (
    <>
      <BackLink href={feesPath(studentId)}>{t('backToFees')}</BackLink>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(fees) => <Checkout fees={fees} studentId={studentId} />}
      </QueryView>
    </>
  );
}

function Checkout({ fees, studentId }: { fees: FamilyFees; studentId: string }) {
  const t = useTranslations('Finance.pay');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const money = useMoney();
  const router = useRouter();
  const refusal = useRefusal('Finance.errors');
  const keyFor = useSubmissionKey();
  const open = openOf(fees.invoices);
  const [chosen, setChosen] = useState(() => open.map(({ id }) => id));
  // Until somebody types, the amount follows the chosen invoices.
  const [typed, setTyped] = useState<string | null>(null);
  const [provider, setProvider] = useState<PaymentProvider>('bkash');
  const [tried, setTried] = useState(false);
  const total = chosenTotal(open, chosen);
  const text = typed ?? plainTaka(total);
  const amount = parseTaka(text);
  const plan = planOf(open, chosen, amount);
  const start = useFamilyChange(studentId, () =>
    service.start(studentId, {
      invoiceIds: chosen,
      amountMinor: amount!,
      provider,
      submissionKey: keyFor([chosen, amount, provider]),
    }),
  );
  if (!fees.canPay || open.length === 0) {
    return (
      <StateMessage
        heading
        icon={CircleCheck}
        title={t('nothing')}
        description={t('nothingBody')}
      />
    );
  }
  return (
    <>
      <PageHeader title={t('title')} description={localized(fees.student.name)} />
      <Card className="max-w-3xl">
        <form
          noValidate
          className="grid gap-6 p-4 md:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            setTried(true);
            if (!plan) return;
            start.mutate(undefined, {
              onSuccess: (payment) => router.push(`${feesPath(studentId)}/pay/${payment.id}`),
            });
          }}
        >
          <SimulationNote />
          <InvoiceChoice invoices={open} chosen={chosen} onChange={setChosen} />
          <Field
            label={t('amount')}
            hint={t('amountHint', { amount: money(total) })}
            error={
              chosen.length === 0
                ? t('chooseOne')
                : !plan && (tried || typed !== null)
                  ? amount !== null && amount > total
                    ? t('tooMuch', { amount: money(total) })
                    : words('errors.amount')
                  : undefined
            }
            required
            className="max-w-xs"
          >
            <Input
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(event) => setTyped(event.target.value)}
            />
          </Field>
          {plan ? <AllocationList plan={plan} invoices={open} /> : null}
          <fieldset>
            <legend id="provider" className="mb-2 text-label font-semibold">
              {t('provider')}
            </legend>
            <RadioCards
              aria-labelledby="provider"
              className="sm:grid-cols-3"
              value={provider}
              onValueChange={(value) => setProvider(value as PaymentProvider)}
              options={providers.map((value) => ({
                value,
                label: words(`method.${value}`),
                hint: t('simulated'),
              }))}
            />
          </fieldset>
          {start.error ? <Alert live tone="danger" title={refusal(start.error)} /> : null}
          <Button
            type="submit"
            size="lg"
            loading={start.isPending || start.isSuccess}
            className="sm:justify-self-start"
          >
            <Wallet aria-hidden />
            {plan && amount !== null ? t('continueWith', { amount: money(amount) }) : t('continue')}
          </Button>
        </form>
      </Card>
    </>
  );
}

/** One payment on its way. Only the provider's own answer moves it, never this page. */
export function FamilyPaymentPage({
  studentId,
  paymentId,
}: {
  studentId: string;
  paymentId: string;
}) {
  const t = useTranslations('Finance.family');
  const common = useTranslations('Common');
  const query = useChildPayment(studentId, paymentId);
  return (
    <>
      <BackLink href={feesPath(studentId)}>{t('backToFees')}</BackLink>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(payment) => <OnlinePayment payment={payment} studentId={studentId} />}
      </QueryView>
    </>
  );
}

type Step = { kind: 'submit'; scenario: MockScenario } | { kind: 'check' } | { kind: 'cancel' };

function OnlinePayment({ payment, studentId }: { payment: Payment; studentId: string }) {
  const t = useTranslations('Finance.pay');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const money = useMoney();
  const refusal = useRefusal('Finance.errors');
  const keyFor = useSubmissionKey();
  const { own } = useQueryKeys();
  const change = useFamilyChange(
    studentId,
    (step: Step) => {
      const body = {
        version: payment.version,
        submissionKey: keyFor([payment.id, payment.version, step]),
      };
      if (step.kind === 'submit') {
        return service.submit(studentId, payment.id, { ...body, scenario: step.scenario });
      }
      return service[step.kind](studentId, payment.id, body);
    },
    (result) => own.childPayment(studentId, result.id),
  );
  const base = feesPath(studentId);
  const outcome = {
    initiated: null,
    pending: null,
    confirmed: { tone: 'success', title: t('done'), body: t('doneBody') },
    refunded: { tone: 'info', title: t('refunded'), body: '' },
    failed: {
      tone: 'danger',
      title: t('failed'),
      body: payment.failure ? words(`failure.${payment.failure}`) : '',
    },
  }[payment.status] as { tone: 'success' | 'info' | 'danger'; title: string; body: string } | null;
  return (
    <>
      <PageHeader
        title={t('paymentTitle', { amount: money(payment.amountMinor) })}
        description={`${localized(payment.student.name)} · ${payment.reference}`}
        action={<PaymentBadge status={payment.status} />}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-4">
          {outcome ? (
            <Alert live tone={outcome.tone} title={outcome.title}>
              <span className="block">{outcome.body}</span>
              <span className="mt-3 flex flex-wrap gap-2">
                {payment.receiptId ? (
                  <Button asChild>
                    <Link href={`${base}/receipts/${payment.receiptId}`}>{t('openReceipt')}</Link>
                  </Button>
                ) : null}
                {payment.status === 'failed' ? (
                  <Button asChild>
                    <Link href={`${base}/pay`}>{t('again')}</Link>
                  </Button>
                ) : null}
              </span>
            </Alert>
          ) : null}
          <ProviderDesk
            payment={payment}
            busy={change.isPending}
            problem={change.error ? refusal(change.error) : null}
            onSubmit={(scenario) => change.mutate({ kind: 'submit', scenario })}
            onCheck={() => change.mutate({ kind: 'check' })}
            onCancel={() => change.mutate({ kind: 'cancel' })}
          />
          {outcome ? <SimulationNote /> : null}
        </div>
        <Card>
          <CardHeader title={t('details')} />
          <div className="grid gap-4 px-4 pb-5 md:px-6">
            <Facts
              items={[
                [t('method'), words(`method.${payment.method}`)],
                ...payment.allocations.map(
                  (part) =>
                    [
                      `${part.invoiceNumber}, ${localized(part.period.name)}`,
                      money(part.amountMinor),
                    ] as const,
                ),
              ]}
            />
            <PaymentTimeline payment={payment} />
          </div>
        </Card>
      </div>
    </>
  );
}
