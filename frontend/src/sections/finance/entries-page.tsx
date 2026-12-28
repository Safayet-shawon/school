'use client';

import { NotebookPen, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { financeService as service } from '@/api/services/finance';
import type { LedgerAccount, MoneyEntry } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { parseTaka } from '@/platform/finance/money';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { MoneyStep } from '@/shared/finance/parts';
import { useEntries, useFinanceOptions, useLedgerAccounts } from '@/shared/finance/queries';
import { entryKeys, entryQueryOf } from '@/shared/finance/query';
import { useMoney } from '@/shared/finance/use-money';
import {
  DateField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { day, optionalText, text } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { TotalsLine } from './totals-line';

const kinds = ['expense', 'income'] as const;

interface Values {
  kind: (typeof kinds)[number];
  accountId: string;
  moneyAccountId: string;
  amountMinor: string;
  on: string;
  reference: string;
  party: string;
  note: string;
}

const chosen = () => z.string().check(z.minLength(1, 'required'));
const schema = z.object({
  kind: z.enum(kinds),
  accountId: chosen(),
  moneyAccountId: chosen(),
  amountMinor: taka(),
  on: day(),
  reference: text(120),
  party: text(120),
  note: optionalText(500),
});

/** Income and costs that have nothing to do with a student: electricity, repairs, a donation. */
export function EntriesPage() {
  const t = useTranslations('Finance.entries');
  const words = useTranslations('Finance');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const can = useCan();
  const keyFor = useSubmissionKey();
  const accounts = useLedgerAccounts().data?.accounts ?? [];
  const options = useFinanceOptions().data;
  const list = useUrlList(entryKeys);
  const query = useEntries(entryQueryOf(list.query));
  const [form, setForm] = useState({ round: 0, open: false });
  const add = useChange((values: Values) => {
    const facts = { ...values, amountMinor: parseTaka(values.amountMinor)! };
    return service.addEntry({ ...facts, submissionKey: keyFor(facts) });
  });
  const columns: Column<MoneyEntry>[] = [
    {
      key: 'what',
      header: t('what'),
      role: 'lead',
      cell: (row) => (
        <>
          <span className="block font-semibold">{localized(row.account.name)}</span>
          <span className="block text-label text-ink-secondary">
            {[row.number, row.party, row.note].filter(Boolean).join(' · ')}
          </span>
        </>
      ),
    },
    { key: 'on', header: t('on'), cell: (row) => dates.date(row.on) },
    { key: 'reference', header: t('reference'), cell: (row) => row.reference || '—' },
    { key: 'money', header: t('moneyAccount'), cell: (row) => localized(row.moneyAccount.name) },
    {
      key: 'kind',
      header: t('kind'),
      cell: (row) => (
        <span className="flex flex-wrap gap-1.5">
          <Badge tone={row.kind === 'income' ? 'success' : 'neutral'}>{t(row.kind)}</Badge>
          {row.reversed ? <Badge tone="warning">{words('ledger.reversed')}</Badge> : null}
        </span>
      ),
    },
    {
      key: 'amount',
      header: t('amount'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{money(row.amountMinor)}</span>,
    },
    ...(can('finance.account')
      ? [
          {
            key: 'reverse',
            header: words('common.action'),
            role: 'action' as const,
            align: 'end' as const,
            cell: (row: MoneyEntry) =>
              row.reversed ? null : (
                <MoneyStep
                  size="sm"
                  variant="secondary"
                  tone="danger"
                  label={words('ledger.reverse')}
                  about={row.number}
                  title={words('ledger.reverseTitle', { number: row.number })}
                  description={words('ledger.reverseBody')}
                  reason="required"
                  facts={[row.journalId]}
                  send={(reason, submissionKey) =>
                    service.reverseJournal(row.journalId, { reason, submissionKey })
                  }
                  done={words('ledger.reversedDone')}
                />
              ),
          },
        ]
      : []),
  ];
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          can('finance.account') ? (
            <Button
              size="lg"
              disabled={accounts.length === 0 || !options}
              onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
            >
              <Plus aria-hidden />
              {t('add')}
            </Button>
          ) : null
        }
      />
      <Card>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            {
              key: 'kind',
              label: t('kind'),
              all: t('both'),
              options: kinds.map((value) => ({ value, label: t(value) })),
            },
            {
              key: 'accountId',
              label: t('account'),
              all: t('allAccounts'),
              options: accounts
                .filter(({ type }) => type === 'income' || type === 'expense')
                .map((row) => ({ value: row.id, label: localized(row.name) })),
            },
            { key: 'from', label: words('common.from'), kind: 'day', later: true },
            { key: 'to', label: words('common.to'), kind: 'day', later: true },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={NotebookPen}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <TotalsLine
                  items={[
                    [t('income'), money(data.totals.incomeMinor)],
                    [t('expense'), money(data.totals.expenseMinor)],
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
      {form.round > 0 && options ? (
        <FormDrawer<Values>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t('add')}
          description={t('addBody')}
          schema={schema}
          submitLabel={t('post')}
          values={{
            kind: 'expense',
            accountId: '',
            moneyAccountId: accounts.find((row) => row.money === 'cash')?.id ?? '',
            amountMinor: '',
            on: options.today,
            reference: '',
            party: '',
            note: '',
          }}
          onSubmit={(values) => add.mutateAsync(values).then(() => toast.success(t('posted')))}
        >
          <Fields accounts={accounts} today={options.today} />
        </FormDrawer>
      ) : null}
    </>
  );
}

function Fields({ accounts, today }: { accounts: readonly LedgerAccount[]; today: string }) {
  const t = useTranslations('Finance.entries');
  const localized = useLocalized();
  const { setValue } = useFormContext<Values>();
  const kind = useWatch<Values, 'kind'>({ name: 'kind' });
  const optionsOf = (rows: readonly LedgerAccount[]) =>
    rows.map((row) => ({ value: row.id, label: `${row.code} ${localized(row.name)}` }));
  return (
    <>
      <RadioField
        name="kind"
        label={t('kind')}
        required
        columns="sm:grid-cols-2"
        options={kinds.map((value) => ({ value, label: t(value) }))}
        // An income account can never hold a cost.
        onChoose={() => setValue('accountId', '')}
      />
      <SelectField
        name="accountId"
        label={t('account')}
        required
        options={optionsOf(accounts.filter((row) => row.type === kind && !row.system))}
      />
      <TwoColumns>
        <MoneyField name="amountMinor" label={t('amount')} required />
        <DateField name="on" label={t('on')} max={today} />
      </TwoColumns>
      <SelectField
        name="moneyAccountId"
        label={t(kind === 'income' ? 'into' : 'outOf')}
        required
        options={optionsOf(accounts.filter((row) => row.money === 'cash' || row.money === 'bank'))}
      />
      <TextField name="party" label={t('party')} hint={t('partyHint')} required most={120} />
      <TextField
        name="reference"
        label={t('reference')}
        hint={t('referenceHint')}
        required
        most={120}
      />
      <TextAreaField name="note" label={t('note')} most={500} />
    </>
  );
}
