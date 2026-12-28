'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, ReceiptText, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FormProvider, useFieldArray, useForm, useWatch, type Resolver } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem } from '@/api/problem';
import { financeService as service } from '@/api/services/finance';
import type { BillingSchedule, FamilyFees, FinanceOptions, InvoiceInput } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { parseTaka, sumOf } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { BackLink, StudentLine } from '@/shared/finance/parts';
import { useFeeAccount, useFinanceOptions } from '@/shared/finance/queries';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { DateField, SelectField, TextField } from '@/shared/forms/fields';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { day, optionalText } from '@/shared/forms/schemas';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { formField, PeriodFields, schedules } from './batch-page';
import { StudentSearch } from './student-search';

interface Values {
  yearId: string;
  schedule: BillingSchedule;
  month: string | null;
  termId: string | null;
  lines: { categoryId: string; amountMinor: string; note: string }[];
  dueOn: string;
}

const schema = z
  .object({
    yearId: z.string().check(z.minLength(1, 'required')),
    schedule: z.enum(schedules),
    month: z.nullable(z.string()),
    termId: z.nullable(z.string()),
    lines: z
      .array(
        z.object({
          categoryId: z.string().check(z.minLength(1, 'required')),
          amountMinor: taka(),
          note: optionalText(120),
        }),
      )
      .check(z.minLength(1, 'required'), z.maxLength(20, 'too_many')),
    dueOn: day(),
  })
  .check((context) => {
    const { schedule, month, termId } = context.value;
    const missing =
      schedule === 'monthly' && !month ? 'month' : schedule === 'term' && !termId ? 'termId' : '';
    if (missing) {
      context.issues.push({
        code: 'custom',
        input: context.value,
        path: [missing],
        message: 'required',
      });
    }
  });

/** One invoice for one student, for whatever the fee structures do not cover. */
export function NewInvoicePage({ studentId }: { studentId?: string }) {
  const t = useTranslations('Finance.newInvoice');
  const invoices = useTranslations('Finance.invoices');
  const router = useRouter();
  return (
    <>
      <BackLink href="/finance/invoices">{invoices('back')}</BackLink>
      <PageHeader title={t('title')} description={t('about')} />
      {studentId ? (
        <ForStudent studentId={studentId} />
      ) : (
        <Card className="max-w-3xl">
          <CardHeader title={t('find')} />
          <StudentSearch onChoose={(id) => router.push(`/finance/invoices/new?studentId=${id}`)} />
        </Card>
      )}
    </>
  );
}

function ForStudent({ studentId }: { studentId: string }) {
  const common = useTranslations('Common');
  const account = useFeeAccount(studentId);
  const options = useFinanceOptions();
  const loading = (
    <Card>
      <SkeletonRows rows={6} label={common('loading')} />
    </Card>
  );
  return (
    <QueryView query={account} loading={loading}>
      {(fees) => (
        <QueryView query={options} loading={loading}>
          {(data) => <InvoiceForm fees={fees} options={data} />}
        </QueryView>
      )}
    </QueryView>
  );
}

function InvoiceForm({ fees, options }: { fees: FamilyFees; options: FinanceOptions }) {
  const t = useTranslations('Finance.newInvoice');
  const bill = useTranslations('Finance.bill');
  const words = useTranslations('Finance');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const named = useNamed();
  const money = useMoney();
  const router = useRouter();
  const refusal = useRefusal('Finance.errors');
  const keyFor = useSubmissionKey();
  const [ready, setReady] = useState<Omit<InvoiceInput, 'submissionKey'> | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema) as unknown as Resolver<Values>,
    defaultValues: {
      yearId: options.years.find(({ status }) => status === 'active')?.id ?? '',
      schedule: 'once',
      month: options.today.slice(0, 7),
      termId: null,
      lines: [{ categoryId: '', amountMinor: '', note: '' }],
      dueOn: '',
    },
  });
  const lines = useFieldArray({ control: form.control, name: 'lines' });
  const [yearId, typed] = useWatch({ control: form.control, name: ['yearId', 'lines'] });
  const total = sumOf(typed, ({ amountMinor }) => parseTaka(amountMinor) ?? 0);
  const issue = useChange((facts: Omit<InvoiceInput, 'submissionKey'>) =>
    service.addInvoice({ ...facts, submissionKey: keyFor(facts) }),
  );

  const look = form.handleSubmit((values) => {
    setProblem(null);
    setReady({
      studentId: fees.studentId,
      yearId: values.yearId,
      period: {
        schedule: values.schedule,
        month: values.schedule === 'monthly' ? values.month : null,
        termId: values.schedule === 'term' ? values.termId : null,
      },
      lines: values.lines.map((line) => ({
        categoryId: line.categoryId,
        amountMinor: parseTaka(line.amountMinor)!,
        note: line.note.trim(),
      })),
      dueOn: values.dueOn,
    });
  });

  return (
    <>
      <LeaveGuard active={form.formState.isDirty && !issue.isSuccess} onLeave={() => undefined} />
      <Card className="max-w-3xl">
        <div className="border-b border-line px-4 py-4 md:px-6">
          <StudentLine student={fees.student} />
        </div>
        <FormProvider {...form}>
          <form noValidate onSubmit={look} className="grid gap-5 p-4 md:p-6">
            {problem ? <Alert live tone="danger" title={problem} /> : null}
            <SelectField
              name="yearId"
              label={bill('year')}
              required
              options={named(
                options.years.filter(({ status }) => status === 'active' || status === 'upcoming'),
              )}
            />
            <PeriodFields options={options} yearId={yearId} />
            <div className="grid gap-4">
              {lines.fields.map((field, index) => (
                <fieldset
                  key={field.id}
                  className="grid items-start gap-4 rounded-control border border-line p-4 sm:grid-cols-2"
                >
                  <legend className="px-1 text-label font-semibold">
                    {t('line', { number: format.number(index + 1) })}
                  </legend>
                  <SelectField
                    name={`lines.${index}.categoryId`}
                    label={words('common.category')}
                    required
                    options={named(options.categories.filter(({ status }) => status === 'active'))}
                  />
                  <MoneyField name={`lines.${index}.amountMinor`} label={t('amount')} required />
                  <TextField
                    name={`lines.${index}.note`}
                    label={t('note')}
                    className="sm:col-span-2"
                    most={120}
                  />
                  {lines.fields.length > 1 ? (
                    <IconButton
                      label={t('removeLine', { number: format.number(index + 1) })}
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
                  onClick={() => lines.append({ categoryId: '', amountMinor: '', note: '' })}
                >
                  <Plus aria-hidden />
                  {t('addLine')}
                </Button>
              ) : null}
            </div>
            <DateField name="dueOn" label={bill('dueOn')} min={options.today} />
            <p className="flex justify-between text-lead font-semibold">
              <span>{t('total')}</span>
              <span className="tabular-nums">{money(total)}</span>
            </p>
            <Button type="submit" size="lg" className="sm:justify-self-start">
              <ReceiptText aria-hidden />
              {t('issue')}
            </Button>
          </form>
        </FormProvider>
      </Card>
      <ConfirmDialog
        open={ready !== null}
        onOpenChange={(open) => (open ? undefined : setReady(null))}
        title={t('confirmTitle', { amount: money(total) })}
        description={t('confirmBody', { name: localized(fees.student.name) })}
        confirmLabel={t('issue')}
        cancelLabel={common('cancel')}
        // Stays busy until the invoice opens, so nobody presses it a second time.
        loading={issue.isPending || issue.isSuccess}
        onConfirm={() =>
          issue.mutate(ready!, {
            onSuccess: (invoice) => {
              toast.success(t('issued', { number: invoice.number }));
              router.push(`/finance/invoices/${invoice.id}`);
            },
            onError: (error) => {
              setReady(null);
              setProblem(refusal(error));
              for (const [field, message] of Object.entries(toProblem(error).fields)) {
                const name = formField(field, form.getValues('schedule'));
                form.setError(name as keyof Values, { type: 'server', message });
              }
            },
          })
        }
      />
    </>
  );
}
