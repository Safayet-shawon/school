'use client';

import { BookOpenCheck, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { financeService as service } from '@/api/services/finance';
import type { JournalEntry, LedgerAccount, LedgerSource, LocalizedText } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { parseTaka, sumOf } from '@/platform/finance/money';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField } from '@/shared/finance/money-field';
import { MoneyStep, PayrollNote } from '@/shared/finance/parts';
import { useFinanceOptions, useJournals, useLedgerAccounts } from '@/shared/finance/queries';
import { journalKeys, journalQueryOf } from '@/shared/finance/query';
import { useMoney } from '@/shared/finance/use-money';
import {
  BothLanguages,
  DateField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
} from '@/shared/forms/fields';
import { bothLanguages, day, text } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { ExportButton } from './export-button';
import { TotalsLine } from './totals-line';

const sources = [
  'opening',
  'invoice',
  'invoice_cancellation',
  'concession',
  'concession_reversal',
  'payment',
  'refund',
  'settlement',
  'entry',
  'manual',
  'reversal',
  'supplier_payment',
  'payroll',
  'supplier_invoice',
  'supplier_adjustment',
  'purchase_return',
  'stock_opening',
  'stock_issue',
  'stock_adjustment',
  'store_sale',
  'store_return',
] as const satisfies readonly LedgerSource[];

/** The books: every posting, and the account it belongs to. Nothing here can be edited. */
export function LedgerPage() {
  const t = useTranslations('Finance.ledger');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'journal', label: t('journal'), content: <Journal /> },
          { value: 'accounts', label: t('accounts'), content: <Accounts /> },
        ]}
      />
    </>
  );
}

/* ---------------------------------------------------------------- Journal */

function Journal() {
  const t = useTranslations('Finance.ledger');
  const words = useTranslations('Finance');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const can = useCan();
  const accounts = useLedgerAccounts().data?.accounts ?? [];
  const today = useFinanceOptions().data?.today;
  const list = useUrlList(journalKeys);
  const query = useJournals(journalQueryOf(list.query));
  return (
    <Card>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
        filters={[
          {
            key: 'accountId',
            label: t('account'),
            all: t('allAccounts'),
            options: accounts.map((row) => ({
              value: row.id,
              label: `${row.code} ${localized(row.name)}`,
            })),
          },
          {
            key: 'source',
            label: t('source'),
            all: t('allSources'),
            options: sources
              .filter((value) => value !== 'payroll' || query.data?.payrollIncluded !== false)
              .map((value) => ({ value, label: t(`sources.${value}`) })),
          },
          { key: 'from', label: words('common.from'), kind: 'day', later: true },
          { key: 'to', label: words('common.to'), kind: 'day', later: true },
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      >
        <ExportButton report="ledger" query={list.query} />
        {can('finance.account') && accounts.length > 0 && today ? (
          <JournalForm accounts={accounts} today={today} />
        ) : null}
      </ListToolbar>
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(data) => (
          <>
            <PayrollNote included={data.payrollIncluded} className="mx-4 mb-4 md:mx-6" />
            {data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={BookOpenCheck}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <ul className="divide-y divide-line">
                  {data.items.map((entry) => (
                    <Posting key={entry.id} entry={entry} />
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )}
          </>
        )}
      </QueryView>
    </Card>
  );
}

function Posting({ entry }: { entry: JournalEntry }) {
  const t = useTranslations('Finance.ledger');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const can = useCan();
  return (
    <li className="px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {entry.number}
            <Badge tone="neutral">{t(`sources.${entry.source}`)}</Badge>
            {entry.reversedById ? <Badge tone="warning">{t('reversed')}</Badge> : null}
          </p>
          <p className="text-label text-ink-secondary">
            {dates.date(entry.on)} · {localized(entry.narration)} · {localized(entry.createdBy)}
          </p>
        </div>
        {entry.reversible && can('finance.account') ? (
          <MoneyStep
            size="sm"
            variant="secondary"
            tone="danger"
            label={t('reverse')}
            about={entry.number}
            title={t('reverseTitle', { number: entry.number })}
            description={t('reverseBody')}
            reason="required"
            facts={[entry.id]}
            send={(reason, submissionKey) =>
              service.reverseJournal(entry.id, { reason, submissionKey })
            }
            done={t('reversedDone')}
          />
        ) : null}
      </div>
      <table className="mt-2 w-full text-left text-label large-text:block">
        <caption className="sr-only">{entry.number}</caption>
        <thead className="large-text:block">
          <tr className="text-caption text-ink-muted large-text:flex large-text:flex-wrap">
            <th scope="col" className="py-1 font-normal large-text:w-full">
              {t('account')}
            </th>
            <th scope="col" className="w-28 py-1 text-right font-normal large-text:w-1/2">
              {t('debit')}
            </th>
            <th scope="col" className="w-28 py-1 text-right font-normal large-text:w-1/2">
              {t('credit')}
            </th>
          </tr>
        </thead>
        <tbody className="large-text:block">
          {entry.lines.map((line, index) => (
            <tr
              key={index}
              className="border-t border-line align-top large-text:flex large-text:flex-wrap"
            >
              <th scope="row" className="py-1.5 pr-2 font-normal large-text:w-full">
                {line.code} {localized(line.name)}
              </th>
              <td className="py-1.5 text-right tabular-nums large-text:w-1/2">
                {line.debitMinor > 0 ? money(line.debitMinor) : ''}
              </td>
              <td className="py-1.5 text-right tabular-nums large-text:w-1/2">
                {line.creditMinor > 0 ? money(line.creditMinor) : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </li>
  );
}

interface JournalValues {
  on: string;
  narration: string;
  lines: { accountId: string; debit: string; credit: string }[];
}

const minorOf = (value: string) => (value.trim() === '' ? 0 : parseTaka(value));

const journalSchema = z.object({
  on: day(),
  narration: text(500),
  lines: z
    .array(
      z
        .object({
          accountId: z.string().check(z.minLength(1, 'required')),
          debit: z.string(),
          credit: z.string(),
        })
        .check((context) => {
          const debit = minorOf(context.value.debit);
          const credit = minorOf(context.value.credit);
          if (debit !== null && credit !== null && debit > 0 !== credit > 0) return;
          context.issues.push({
            code: 'custom',
            input: context.value,
            path: [credit === null ? 'credit' : 'debit'],
            message: 'one_of_two',
          });
        }),
    )
    .check(z.minLength(2, 'required')),
});

const emptyLine = { accountId: '', debit: '', credit: '' };

function JournalForm({ accounts, today }: { accounts: readonly LedgerAccount[]; today: string }) {
  const t = useTranslations('Finance.ledger');
  const keyFor = useSubmissionKey();
  const [form, setForm] = useState({ round: 0, open: false });
  const post = useChange((values: JournalValues) => {
    const facts = {
      on: values.on,
      narration: values.narration.trim(),
      lines: values.lines.map((line) => ({
        accountId: line.accountId,
        debitMinor: minorOf(line.debit) ?? 0,
        creditMinor: minorOf(line.credit) ?? 0,
      })),
    };
    return service.addJournal({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <>
      <Button onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}>
        <Plus aria-hidden />
        {t('add')}
      </Button>
      {form.round > 0 ? (
        <FormDrawer<JournalValues>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t('add')}
          description={t('addBody')}
          schema={journalSchema}
          submitLabel={t('post')}
          values={{ on: today, narration: '', lines: [emptyLine, emptyLine] }}
          onSubmit={(values) => post.mutateAsync(values).then(() => toast.success(t('posted')))}
        >
          <JournalFields accounts={accounts} today={today} />
        </FormDrawer>
      ) : null}
    </>
  );
}

function JournalFields({ accounts, today }: { accounts: readonly LedgerAccount[]; today: string }) {
  const t = useTranslations('Finance.ledger');
  const bill = useTranslations('Finance.newInvoice');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const { control } = useFormContext<JournalValues>();
  const lines = useFieldArray({ control, name: 'lines' });
  const typed = useWatch({ control, name: 'lines' });
  const debit = sumOf(typed, (line) => minorOf(line.debit) ?? 0);
  const credit = sumOf(typed, (line) => minorOf(line.credit) ?? 0);
  // The accounts of the system are written by invoices, payments and settlements alone.
  const options = accounts
    .filter(({ system }) => !system)
    .map((row) => ({ value: row.id, label: `${row.code} ${localized(row.name)}` }));
  return (
    <>
      <DateField name="on" label={t('on')} max={today} />
      <TextAreaField name="narration" label={t('narration')} required most={500} />
      {lines.fields.map((field, index) => (
        <fieldset
          key={field.id}
          className="grid items-start gap-4 rounded-control border border-line p-4 sm:grid-cols-2"
        >
          <legend className="px-1 text-label font-semibold">
            {bill('line', { number: format.number(index + 1) })}
          </legend>
          <SelectField
            name={`lines.${index}.accountId`}
            label={t('account')}
            required
            className="sm:col-span-2"
            options={options}
          />
          <MoneyField name={`lines.${index}.debit`} label={t('debit')} />
          <MoneyField name={`lines.${index}.credit`} label={t('credit')} />
          {lines.fields.length > 2 ? (
            <IconButton
              label={bill('removeLine', { number: format.number(index + 1) })}
              onClick={() => lines.remove(index)}
            >
              <Trash2 aria-hidden />
            </IconButton>
          ) : null}
        </fieldset>
      ))}
      {lines.fields.length < 20 ? (
        <Button
          variant="secondary"
          className="justify-self-start"
          onClick={() => lines.append(emptyLine)}
        >
          <Plus aria-hidden />
          {bill('addLine')}
        </Button>
      ) : null}
      <div role="status">
        <Alert
          tone={debit === credit && debit > 0 ? 'success' : 'warning'}
          title={
            debit === credit && debit > 0
              ? t('balanced', { amount: money(debit) })
              : t('notBalanced', { debit: money(debit), credit: money(credit) })
          }
        />
      </div>
    </>
  );
}

/* --------------------------------------------------------------- Accounts */

const accountTypes = ['asset', 'liability', 'equity', 'income', 'expense'] as const;

interface AccountValues {
  code: string;
  name: LocalizedText;
  type: (typeof accountTypes)[number];
  money: 'none' | 'cash' | 'bank';
}

const accountSchema = z.object({
  code: z.string().check(z.regex(/^[0-9]{4}$/, 'account_code')),
  name: bothLanguages(),
  type: z.enum(accountTypes),
  money: z.enum(['none', 'cash', 'bank']),
});

function Accounts() {
  const t = useTranslations('Finance.ledger');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const money = useMoney();
  const can = useCan();
  const query = useLedgerAccounts();
  const [form, setForm] = useState({ round: 0, open: false });
  const add = useChange(({ money: held, ...values }: AccountValues) =>
    service.addAccount({
      ...values,
      money: values.type === 'asset' && held !== 'none' ? held : null,
    }),
  );
  const columns: Column<LedgerAccount>[] = [
    {
      key: 'name',
      header: t('account'),
      role: 'lead',
      cell: (row) => (
        <>
          <Link
            href={`/finance/ledger?accountId=${row.id}`}
            className="inline-flex min-h-11 items-center font-semibold hover:text-primary hover:underline md:min-h-0"
          >
            {row.code} {localized(row.name)}
          </Link>
          <span className="flex flex-wrap items-center gap-1.5 text-label text-ink-secondary">
            {t(`types.${row.type}`)}
            {row.money ? <Badge tone="info">{t(`held.${row.money}`)}</Badge> : null}
          </span>
        </>
      ),
    },
    { key: 'debit', header: t('debit'), align: 'end', cell: (row) => money(row.debitMinor) },
    { key: 'credit', header: t('credit'), align: 'end', cell: (row) => money(row.creditMinor) },
    {
      key: 'balance',
      header: t('balance'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{money(row.balanceMinor)}</span>,
    },
  ];
  return (
    <Card>
      {can('finance.account') ? (
        <div className="flex justify-end px-4 py-4 md:px-6">
          <Button onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}>
            <Plus aria-hidden />
            {t('addAccount')}
          </Button>
        </div>
      ) : null}
      <QueryView query={query} loading={<SkeletonRows rows={8} label={common('loading')} />}>
        {(data) => (
          <>
            <PayrollNote included={data.payrollIncluded} className="mx-4 my-4 md:mx-6" />
            <TotalsLine
              items={[
                [t('debit'), money(data.debitMinor)],
                [t('credit'), money(data.creditMinor)],
                [
                  t('check'),
                  t(data.debitMinor === data.creditMinor ? 'inBalance' : 'outOfBalance'),
                ],
              ]}
            />
            <DataTable
              caption={t('accounts')}
              columns={columns}
              rows={data.accounts}
              getKey={(row) => row.id}
            />
          </>
        )}
      </QueryView>
      {form.round > 0 ? (
        <FormDrawer<AccountValues>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t('addAccount')}
          description={t('accountBody')}
          schema={accountSchema}
          submitLabel={admin('save')}
          values={{ code: '', name: { en: '', bn: '' }, type: 'expense', money: 'none' }}
          onSubmit={(values) =>
            add.mutateAsync(values).then(() => toast.success(t('accountSaved')))
          }
        >
          <AccountFields />
        </FormDrawer>
      ) : null}
    </Card>
  );
}

function AccountFields() {
  const t = useTranslations('Finance.ledger');
  const admin = useTranslations('Admin.common');
  const type = useWatch<AccountValues, 'type'>({ name: 'type' });
  return (
    <>
      <TextField name="code" label={t('code')} hint={t('codeHint')} inputMode="numeric" required />
      <BothLanguages name="name" label={admin('name')} />
      <SelectField
        name="type"
        label={t('type')}
        required
        options={accountTypes.map((value) => ({ value, label: t(`types.${value}`) }))}
      />
      {type === 'asset' ? (
        <RadioField
          name="money"
          label={t('holds')}
          required
          columns="sm:grid-cols-3"
          options={(['none', 'cash', 'bank'] as const).map((value) => ({
            value,
            label: t(`held.${value}`),
          }))}
        />
      ) : null}
    </>
  );
}
