'use client';

import { BadgeCheck, CircleCheck, HandCoins, Printer, UserRoundSearch } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { financeService as service } from '@/api/services/finance';
import type { FamilyFees, Payment, PaymentMethod } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import {
  AllocationList,
  chosenTotal,
  InvoiceChoice,
  openOf,
  planOf,
} from '@/shared/finance/invoice-choice';
import { SimulationNote, StudentLine } from '@/shared/finance/parts';
import { useFeeAccount } from '@/shared/finance/queries';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { StudentSearch } from './student-search';

const methods = ['cash', 'bkash', 'nagad', 'bank'] as const;

/** The desk: find the student, look at the account, take the money, hand over the receipt. */
export function CollectPage({ studentId }: { studentId?: string }) {
  const t = useTranslations('Finance.collect');
  const router = useRouter();
  const choose = (id?: string) =>
    router.push(id ? `/finance/collect?studentId=${id}` : '/finance/collect');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      {studentId ? (
        <Account key={studentId} studentId={studentId} onOther={() => choose()} />
      ) : (
        <Card className="max-w-3xl">
          <CardHeader title={t('stepFind')} description={t('stepFindBody')} />
          <StudentSearch onChoose={choose} />
        </Card>
      )}
    </>
  );
}

function Account({ studentId, onOther }: { studentId: string; onOther: () => void }) {
  const t = useTranslations('Finance.collect');
  const common = useTranslations('Common');
  const query = useFeeAccount(studentId);
  const [taken, setTaken] = useState<Payment | null>(null);
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={6} label={common('loading')} />
        </Card>
      }
    >
      {(fees) => (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Card>
            <CardHeader
              title={t('stepVerify')}
              action={
                <Button variant="ghost" size="sm" onClick={onOther}>
                  <UserRoundSearch aria-hidden />
                  {t('other')}
                </Button>
              }
            />
            <AccountFacts fees={fees} />
          </Card>
          {taken ? (
            <Taken payment={taken} onNext={onOther} onMore={() => setTaken(null)} />
          ) : (
            <TakeMoney fees={fees} onTaken={setTaken} />
          )}
        </div>
      )}
    </QueryView>
  );
}

function AccountFacts({ fees }: { fees: FamilyFees }) {
  const t = useTranslations('Finance.family');
  const collect = useTranslations('Finance.collect');
  const money = useMoney();
  return (
    <div className="px-4 pb-5 md:px-6">
      <StudentLine student={fees.student} />
      <Facts
        items={[
          [t('billed'), money(fees.billedMinor)],
          [t('paid'), money(fees.paidMinor)],
          [t('due'), money(fees.dueMinor)],
          [t('overdue'), money(fees.overdueMinor)],
        ]}
      />
      <Button asChild variant="secondary" size="sm" className="mt-3">
        <Link href={`/finance/students/${fees.studentId}`}>{collect('wholeAccount')}</Link>
      </Button>
    </div>
  );
}

function TakeMoney({ fees, onTaken }: { fees: FamilyFees; onTaken: (payment: Payment) => void }) {
  const t = useTranslations('Finance.collect');
  const pay = useTranslations('Finance.pay');
  const words = useTranslations('Finance');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const money = useMoney();
  const router = useRouter();
  const refusal = useRefusal('Finance.errors');
  const keyFor = useSubmissionKey();
  const open = openOf(fees.invoices);
  // The oldest one is what a family usually comes for.
  const [chosen, setChosen] = useState(() => open.slice(0, 1).map(({ id }) => id));
  const [typed, setTyped] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [payerName, setPayerName] = useState('');
  const [asking, setAsking] = useState(false);
  const [tried, setTried] = useState(false);
  const total = chosenTotal(open, chosen);
  const text = typed ?? plainTaka(total);
  const amount = parseTaka(text);
  const plan = planOf(open, chosen, amount);
  const facts = {
    studentId: fees.studentId,
    invoiceIds: chosen,
    amountMinor: amount ?? 0,
    method,
    payerName: payerName.trim(),
    note: '',
  };
  const take = useChange(() => service.collect({ ...facts, submissionKey: keyFor(facts) }));
  if (open.length === 0) {
    return (
      <Card>
        <StateMessage
          icon={CircleCheck}
          title={pay('nothing')}
          description={fees.pendingMinor > 0 ? t('onItsWay') : pay('nothingBody')}
        />
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader title={t('stepTake')} description={t('rule')} />
      <form
        noValidate
        className="grid gap-6 px-4 pb-6 md:px-6"
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (!plan) return;
          take.reset();
          setAsking(true);
        }}
      >
        <InvoiceChoice invoices={open} chosen={chosen} onChange={setChosen} />
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <Field
            label={pay('amount')}
            hint={pay('amountHint', { amount: money(total) })}
            required
            error={
              chosen.length === 0
                ? pay('chooseOne')
                : !plan && (tried || typed !== null)
                  ? amount !== null && amount > total
                    ? pay('tooMuch', { amount: money(total) })
                    : words('errors.amount')
                  : undefined
            }
          >
            <Input
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(event) => setTyped(event.target.value)}
            />
          </Field>
          <Field label={t('payer')} hint={t('payerHint')} optionalText={common('optional')}>
            <Input
              autoComplete="off"
              maxLength={120}
              value={payerName}
              onChange={(event) => setPayerName(event.target.value)}
            />
          </Field>
        </div>
        <fieldset>
          <legend id="method" className="mb-2 text-label font-semibold">
            {t('method')}
          </legend>
          <RadioCards
            aria-labelledby="method"
            className="sm:grid-cols-2"
            value={method}
            onValueChange={(value) => setMethod(value as PaymentMethod)}
            options={methods.map((value) => ({
              value,
              label: words(`method.${value}`),
              hint: value === 'cash' ? t('cashHint') : t('providerHint'),
            }))}
          />
        </fieldset>
        {method === 'cash' ? null : <SimulationNote />}
        {plan ? <AllocationList plan={plan} invoices={open} /> : null}
        <Button type="submit" size="lg" className="sm:justify-self-start">
          <HandCoins aria-hidden />
          {t('next')}
        </Button>
      </form>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('confirmTitle', { amount: money(amount ?? 0) })}
        description={t(method === 'cash' ? 'confirmCash' : 'confirmProvider', {
          name: localized(fees.student.name),
          id: fees.student.institutionalId,
        })}
        confirmLabel={t(method === 'cash' ? 'confirm' : 'start')}
        cancelLabel={common('cancel')}
        // An online payment opens its own page, and the button stays busy until then.
        loading={take.isPending || (take.isSuccess && take.data.status !== 'confirmed')}
        onConfirm={() =>
          take.mutate(undefined, {
            onSuccess: (payment) => {
              if (payment.status === 'confirmed') {
                setAsking(false);
                onTaken(payment);
              } else router.push(`/finance/payments/${payment.id}`);
            },
          })
        }
      >
        {take.error ? <Alert live tone="danger" title={refusal(take.error)} /> : null}
        {plan ? <AllocationList plan={plan} invoices={open} /> : null}
      </ConfirmDialog>
    </Card>
  );
}

function Taken({
  payment,
  onNext,
  onMore,
}: {
  payment: Payment;
  onNext: () => void;
  onMore: () => void;
}) {
  const t = useTranslations('Finance.collect');
  const money = useMoney();
  return (
    <Card>
      <StateMessage
        role="status"
        icon={BadgeCheck}
        title={t('taken', { amount: money(payment.amountMinor) })}
        description={t('takenBody', { number: payment.receiptNumber ?? '' })}
        action={
          <span className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href={`/finance/receipts/${payment.receiptId}`}>
                <Printer aria-hidden />
                {t('openReceipt')}
              </Link>
            </Button>
            <Button variant="secondary" onClick={onNext}>
              {t('nextStudent')}
            </Button>
            <Button variant="ghost" onClick={onMore}>
              {t('sameStudent')}
            </Button>
          </span>
        }
      />
    </Card>
  );
}
