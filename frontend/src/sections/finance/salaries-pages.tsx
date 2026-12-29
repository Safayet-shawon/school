'use client';

import { Banknote, BookOpen, ChevronRight, HandCoins, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { get, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { payrollService as service } from '@/api/services/staff';
import type { PayrollPayable, PayrollPayout, PayrollPayoutInput } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { FieldError } from '@/design-system/components/field';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField } from '@/shared/finance/money-field';
import { BackLink, Figure, Figures, SimulationNote } from '@/shared/finance/parts';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { CheckField, DateField, SelectField, TextField, TwoColumns } from '@/shared/forms/fields';
import { choice, day, text } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { FormDrawer } from '@/shared/records/form-drawer';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { SettlementBadge } from '@/shared/staff/badges';
import { LoadingCard, PersonLine, StaffStep } from '@/shared/staff/parts';
import { placed } from '@/shared/staff/placed';
import { usePayable, usePayables, useStaffKeys } from '@/shared/staff/queries';
import { payableKeys, payableQueryOf } from '@/shared/staff/query';

/** Approved payrolls and what is still to pay. How an amount came about stays with HR. */
export function SalariesPage() {
  const t = useTranslations('Hr.payout');
  const words = useTranslations('Hr.settlement');
  const payroll = useTranslations('Hr.payroll');
  const common = useTranslations('Common');
  const money = useMoney();
  const monthName = useMonthName();
  const list = useUrlList(payableKeys);
  const query = usePayables(payableQueryOf(list.query));
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <SimulationNote className="mb-4" />
      <Card>
        <ListToolbar
          filters={[
            {
              key: 'settlement',
              label: t('payment'),
              all: t('allPayments'),
              options: (['unpaid', 'partly_paid', 'paid'] as const).map((value) => ({
                value,
                label: words(value),
              })),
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
                description={t('noneBody')}
              />
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {data.items.map((row) => (
                    <li key={row.runId}>
                      <Link
                        href={`/finance/salaries/${row.runId}`}
                        className="flex items-center gap-4 px-4 py-4 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2 font-semibold">
                            {monthName(row.month)}
                            <SettlementBadge status={row.settlement} />
                          </span>
                          <span className="block text-label text-ink-secondary">
                            {row.reference} · {payroll('people', { count: row.employees })}
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block text-label text-ink-secondary">{t('toPay')}</span>
                          <span className="block font-semibold tabular-nums">
                            {money(row.outstandingMinor)}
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

export function SalaryPayoutPage({ runId, today }: { runId: string; today: string }) {
  const t = useTranslations('Hr.payout');
  const query = usePayable(runId);
  return (
    <>
      <BackLink href="/finance/salaries">{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard rows={8} />}>
        {(payable) => <Payable payable={payable} today={today} />}
      </QueryView>
    </>
  );
}

function Payable({ payable, today }: { payable: PayrollPayable; today: string }) {
  const t = useTranslations('Hr.payout');
  const payroll = useTranslations('Hr.payroll');
  const money = useMoney();
  const monthName = useMonthName();
  const moment = useMoment();
  const [form, setForm] = useState({ round: 0, open: false });
  return (
    <div className="grid grid-cols-1 gap-4">
      <PageHeader
        title={t('ofMonth', { month: monthName(payable.month) })}
        description={`${payable.reference} · ${t('approved', { when: moment(payable.approvedAt) })}`}
        action={
          payable.may.settle ? (
            <Button
              size="lg"
              className="max-sm:w-full"
              onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
            >
              <HandCoins aria-hidden />
              {t('pay')}
            </Button>
          ) : (
            <SettlementBadge status={payable.settlement} />
          )
        }
      />
      <SimulationNote />
      {payable.waitsFor ? (
        <Alert tone="info" title={payroll(`waits_${payable.waitsFor}`)}>
          {t('waitsBody')}
        </Alert>
      ) : null}
      <Figures>
        <Figure label={payroll('net')} value={money(payable.netMinor)} />
        <Figure label={t('paid')} value={money(payable.settledMinor)} tone="success" />
        <Figure label={t('toPay')} value={money(payable.outstandingMinor)} />
        <Figure label={t('journal')} value={payable.journalNumber} hint={t('journalHint')} />
      </Figures>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t('people')} />
          <ul className="divide-y divide-line border-t border-line">
            {payable.lines.map((line) => (
              <li
                key={line.employee.id}
                className="flex items-center justify-between gap-4 px-4 py-3 md:px-6"
              >
                <PersonLine person={line.employee} />
                <span className="shrink-0 text-right">
                  <span className="block font-semibold tabular-nums">{money(line.netMinor)}</span>
                  <span className="block text-label text-ink-secondary">
                    {line.outstandingMinor === 0
                      ? t('fullyPaid')
                      : t('open', { amount: money(line.outstandingMinor) })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title={t('payouts')} />
          {payable.payouts.length === 0 ? (
            <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noPayouts')}</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {payable.payouts.map((payout) => (
                <Payout key={payout.id} payout={payout} runId={payable.runId} />
              ))}
            </ul>
          )}
        </Card>
      </div>
      {form.round > 0 ? (
        <PayoutForm
          key={form.round}
          payable={payable}
          today={today}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
        />
      ) : null}
    </div>
  );
}

function Payout({ payout, runId }: { payout: PayrollPayout; runId: string }) {
  const t = useTranslations('Hr.payout');
  const payroll = useTranslations('Hr.payroll');
  const localized = useLocalized();
  const money = useMoney();
  const dates = useDates();
  const moment = useMoment();
  const record = useStaffKeys().payable(runId);
  return (
    <li className="px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {payout.number}
          {payout.reversedAt ? <Badge tone="danger">{t('reversed')}</Badge> : null}
        </p>
        <p
          className={`font-semibold tabular-nums ${payout.reversedAt ? 'text-ink-muted line-through' : ''}`}
        >
          {money(payout.totalMinor)}
        </p>
      </div>
      <p className="text-label wrap-anywhere text-ink-secondary">
        {dates.date(payout.on)} · {localized(payout.account.name)} · {payout.reference}
      </p>
      <p className="text-label text-ink-secondary">
        {payroll('people', { count: payout.lines.length })} · {localized(payout.paidBy)},{' '}
        {moment(payout.paidAt)}
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-label text-ink-secondary">
        <BookOpen className="size-4" aria-hidden />
        {t('inJournal', { number: payout.journalNumber })}
      </p>
      {payout.reversedBy && payout.reversedAt ? (
        <p className="mt-1 text-label wrap-anywhere">
          {t('reversedBy', {
            name: localized(payout.reversedBy),
            when: moment(payout.reversedAt),
          })}{' '}
          · {payout.reversalReason}
        </p>
      ) : null}
      {payout.may.reverse ? (
        <StaffStep
          className="mt-3"
          size="sm"
          variant="secondary"
          tone="danger"
          label={t('reverse')}
          about={payout.number}
          icon={<Undo2 aria-hidden />}
          title={t('reverseTitle', { number: payout.number })}
          description={t('reverseBody')}
          reason="required"
          facts={[payout.id, payout.version]}
          send={(reason, submissionKey) =>
            service.reverseSettlement(payout.id, {
              version: payout.version,
              submissionKey,
              reason,
            })
          }
          record={record}
          done={t('reverseDone')}
        />
      ) : null}
    </li>
  );
}

interface Row {
  employeeId: string;
  on: boolean;
  amountMinor: string;
}
interface Values {
  moneyAccountId: string;
  on: string;
  reference: string;
  lines: Row[];
}
const schema = z.object({
  moneyAccountId: choice(),
  on: day(),
  reference: text(120),
  lines: z
    .array(
      z.object({ employeeId: z.string(), on: z.boolean(), amountMinor: z.string() }).check(
        z.refine((row) => !row.on || (parseTaka(row.amountMinor) ?? 0) > 0, {
          error: 'amount',
          path: ['amountMinor'],
        }),
      ),
    )
    .check(z.refine((rows) => rows.some(({ on }) => on), 'nothing_chosen')),
});

/** Whole or in part. Every person stands with what is still to pay, and nobody pays themselves. */
function PayoutForm({
  payable,
  today,
  open,
  onOpenChange,
}: {
  payable: PayrollPayable;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Hr.payout');
  const localized = useLocalized();
  const money = useMoney();
  const keyFor = useSubmissionKey();
  const keys = useStaffKeys();
  const waiting = payable.lines.filter((line) => line.outstandingMinor > 0 && !line.own);
  const save = useChange(
    (body: PayrollPayoutInput) => service.settle(payable.runId, body),
    keys.payable(payable.runId),
  );
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('pay')}
      description={t('payBody')}
      schema={schema}
      submitLabel={t('record')}
      values={{
        moneyAccountId: '',
        on: today,
        reference: '',
        lines: waiting.map((line) => ({
          employeeId: line.employee.id,
          on: true,
          amountMinor: plainTaka(line.outstandingMinor),
        })),
      }}
      onSubmit={async (values) => {
        const rows = values.lines.flatMap(({ on }, index) => (on ? [index] : []));
        const facts = {
          version: payable.version,
          moneyAccountId: values.moneyAccountId,
          on: values.on,
          reference: values.reference,
          lines: rows.map((index) => {
            const { employeeId, amountMinor } = values.lines[index]!;
            return { employeeId, amountMinor: parseTaka(amountMinor)! };
          }),
        };
        try {
          await save.mutateAsync({ ...facts, submissionKey: keyFor(facts) });
        } catch (error) {
          throw placed(error, 'lines', rows);
        }
        toast.success(t('recorded'));
      }}
    >
      <SimulationNote />
      <SelectField
        name="moneyAccountId"
        label={t('account')}
        required
        options={payable.accounts.map((account) => ({
          value: account.id,
          label: t('accountHolds', {
            name: localized(account.name),
            amount: money(account.balanceMinor),
          }),
        }))}
      />
      <TwoColumns>
        <DateField name="on" label={t('date')} max={today} />
        <TextField
          name="reference"
          label={t('reference')}
          hint={t('referenceHint')}
          required
          most={120}
        />
      </TwoColumns>
      <PayoutLines lines={waiting} />
    </FormDrawer>
  );
}

function PayoutLines({ lines }: { lines: PayrollPayable['lines'] }) {
  const t = useTranslations('Hr.payout');
  const localized = useLocalized();
  const money = useMoney();
  const words = useErrorText();
  const { formState } = useFormContext<Values>();
  const rows = useWatch<Values, 'lines'>({ name: 'lines' });
  const error = get(formState.errors, 'lines') as
    { message?: string; root?: { message?: string } } | undefined;
  const total = rows.reduce(
    (sum, row) => sum + (row.on ? (parseTaka(row.amountMinor) ?? 0) : 0),
    0,
  );
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-semibold">{t('people')}</legend>
      {lines.map((line, index) => (
        <div
          key={line.employee.id}
          className="grid items-start gap-x-4 rounded-control border border-line px-3 py-2 sm:grid-cols-2"
        >
          <CheckField
            name={`lines.${index}.on`}
            label={localized(line.employee.name)}
            hint={t('open', { amount: money(line.outstandingMinor) })}
          />
          {rows[index]?.on ? (
            <MoneyField
              name={`lines.${index}.amountMinor`}
              label={
                <>
                  {t('amount')}
                  <span className="sr-only">: {localized(line.employee.name)}</span>
                </>
              }
              required
            />
          ) : null}
        </div>
      ))}
      <FieldError message={words(error?.root?.message ?? error?.message)} />
      <p
        aria-live="polite"
        className="flex justify-between gap-4 px-3 pt-2 text-lead font-semibold"
      >
        {t('total')}
        <span className="tabular-nums">{money(total)}</span>
      </p>
    </fieldset>
  );
}
