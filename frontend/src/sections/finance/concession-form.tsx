'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { financeService as service } from '@/api/services/finance';
import type { ConcessionKind, Invoice } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { parseTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { limits } from '@/shared/academic-planning/limits';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { freeOf } from '@/shared/finance/invoice-choice';
import { MoneyField } from '@/shared/finance/money-field';
import { useFinanceOptions } from '@/shared/finance/queries';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { NumberField, RadioField, SelectField, TextAreaField } from '@/shared/forms/fields';
import { text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';

const kinds = ['discount', 'scholarship', 'correction'] as const;

interface Values {
  kind: ConcessionKind;
  how: 'amount' | 'percent';
  amountMinor: string;
  percent: number;
  categoryId: string | null;
  yearId: string | null;
  reason: string;
}

const schema = (forCategory: boolean) =>
  z
    .object({
      kind: z.enum(kinds),
      how: z.enum(['amount', 'percent']),
      amountMinor: z.string(),
      percent: z.number('number'),
      categoryId: z.nullable(z.string()),
      yearId: z.nullable(z.string()),
      reason: text(limits.reason),
    })
    .check((context) => {
      const { how, amountMinor, percent, categoryId, yearId } = context.value;
      const fail = (field: string, message: string) =>
        context.issues.push({ code: 'custom', input: context.value, path: [field], message });
      if (how === 'amount' && !((parseTaka(amountMinor) ?? 0) > 0)) fail('amountMinor', 'amount');
      if (how === 'percent' && !(Number.isInteger(percent) && percent >= 1 && percent <= 100)) {
        fail('percent', 'percent');
      }
      if (forCategory && !categoryId) fail('categoryId', 'required');
      if (forCategory && !yearId) fail('yearId', 'required');
    });

/** Asks for a discount on one invoice, or for one that lasts the year for one kind of fee. */
export function ConcessionButton({
  studentId,
  invoice,
  children,
}: {
  studentId: string;
  invoice?: Invoice;
  children: ReactNode;
}) {
  const t = useTranslations('Finance.concession');
  const money = useMoney();
  const keyFor = useSubmissionKey();
  const options = useFinanceOptions().data;
  const [form, setForm] = useState({ round: 0, open: false });
  const ask = useChange((values: Values) => {
    const facts = {
      studentId,
      kind: values.kind,
      scope: invoice ? ('invoice' as const) : ('category' as const),
      invoiceId: invoice?.id ?? null,
      categoryId: invoice ? null : values.categoryId,
      yearId: invoice ? null : values.yearId,
      amountMinor: values.how === 'amount' ? parseTaka(values.amountMinor) : null,
      percent: values.how === 'percent' ? values.percent : null,
      reason: values.reason.trim(),
    };
    return service.requestConcession({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <>
      <Button
        variant="secondary"
        size="lg"
        disabled={!options}
        onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
      >
        {children}
      </Button>
      {form.round > 0 && options ? (
        <FormDrawer<Values>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t('title')}
          description={
            invoice
              ? t('invoiceBody', { number: invoice.number, amount: money(freeOf(invoice)) })
              : t('categoryBody')
          }
          schema={schema(!invoice)}
          submitLabel={t('send')}
          values={{
            kind: 'discount',
            how: 'amount',
            amountMinor: '',
            percent: 10,
            categoryId: options.categories.find(({ kind }) => kind === 'tuition')?.id ?? null,
            yearId: options.years.find(({ status }) => status === 'active')?.id ?? null,
            reason: '',
          }}
          onSubmit={(values) => ask.mutateAsync(values).then(() => toast.success(t('sent')))}
        >
          <Fields forCategory={!invoice} options={options} />
        </FormDrawer>
      ) : null}
    </>
  );
}

function Fields({
  forCategory,
  options,
}: {
  forCategory: boolean;
  options: NonNullable<ReturnType<typeof useFinanceOptions>['data']>;
}) {
  const t = useTranslations('Finance.concession');
  const words = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const named = useNamed();
  const how = useWatch<Values, 'how'>({ name: 'how' });
  return (
    <>
      <RadioField
        name="kind"
        label={t('kind')}
        required
        options={kinds.map((value) => ({ value, label: words(`adjustment.${value}`) }))}
        columns="sm:grid-cols-3"
      />
      {forCategory ? (
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <SelectField
            name="categoryId"
            label={words('common.category')}
            required
            options={named(options.categories.filter(({ status }) => status === 'active'))}
          />
          <SelectField
            name="yearId"
            label={admin('year')}
            required
            options={named(
              options.years.filter(({ status }) => status === 'active' || status === 'upcoming'),
            )}
          />
        </div>
      ) : null}
      <RadioField
        name="how"
        label={t('how')}
        required
        options={[
          { value: 'amount', label: t(forCategory ? 'amountEach' : 'amount') },
          { value: 'percent', label: t('percent') },
        ]}
        columns="sm:grid-cols-2"
      />
      {how === 'percent' ? (
        <NumberField name="percent" label={t('percentValue')} min={1} max={100} />
      ) : (
        <MoneyField name="amountMinor" label={t('amountValue')} required />
      )}
      <TextAreaField
        name="reason"
        label={admin('reason')}
        hint={t('reasonHint')}
        required
        most={limits.reason}
      />
    </>
  );
}
