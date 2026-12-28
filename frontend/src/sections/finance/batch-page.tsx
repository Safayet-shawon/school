'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck, Eye, ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FormProvider, useForm, useWatch, type Resolver } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem } from '@/api/problem';
import { financeService as service } from '@/api/services/finance';
import type {
  BillingSchedule,
  FinanceOptions,
  InvoiceBatch,
  InvoiceBatchPlan,
  InvoiceBatchPreview,
} from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink } from '@/shared/finance/parts';
import { useFinanceOptions } from '@/shared/finance/queries';
import { monthsOfYear } from '@/shared/finance/query';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { ChecksField, DateField, RadioField, SelectField } from '@/shared/forms/fields';
import { day } from '@/shared/forms/schemas';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { TotalsLine } from './totals-line';

export const schedules = ['monthly', 'term', 'once'] as const;

interface Values {
  yearId: string;
  classIds: string[];
  sectionId: string | null;
  categoryIds: string[];
  schedule: BillingSchedule;
  month: string | null;
  termId: string | null;
  dueOn: string;
}

const schema = z
  .object({
    yearId: z.string().check(z.minLength(1, 'required')),
    classIds: z.array(z.string()).check(z.minLength(1, 'nothing_chosen')),
    sectionId: z.nullable(z.string()),
    categoryIds: z.array(z.string()).check(z.minLength(1, 'nothing_chosen')),
    schedule: z.enum(schedules),
    month: z.nullable(z.string()),
    termId: z.nullable(z.string()),
    dueOn: day(),
  })
  .check((context) => {
    const { schedule, month, termId } = context.value;
    const fail = (field: string) =>
      context.issues.push({
        code: 'custom',
        input: context.value,
        path: [field],
        message: 'required',
      });
    if (schedule === 'monthly' && !month) fail('month');
    if (schedule === 'term' && !termId) fail('termId');
  });

/** Month, term or once, with the month or the term it is about. Also used for one invoice. */
export function PeriodFields({ options, yearId }: { options: FinanceOptions; yearId: string }) {
  const t = useTranslations('Finance.bill');
  const words = useTranslations('Finance');
  const named = useNamed();
  const monthName = useMonthName();
  const schedule = useWatch<Values, 'schedule'>({ name: 'schedule' });
  const year = options.years.find(({ id }) => id === yearId);
  return (
    <>
      <RadioField
        name="schedule"
        label={t('schedule')}
        required
        columns="sm:grid-cols-3"
        options={schedules.map((value) => ({ value, label: words(`schedule.${value}`) }))}
      />
      {schedule === 'monthly' ? (
        <SelectField
          name="month"
          label={words('common.month')}
          required
          options={monthsOfYear(year).map((value) => ({ value, label: monthName(value) }))}
        />
      ) : null}
      {schedule === 'term' ? (
        <SelectField
          name="termId"
          label={t('term')}
          required
          options={named(options.terms.filter((term) => term.yearId === yearId))}
        />
      ) : null}
    </>
  );
}

/** Both the API's names and the form's: a problem with the period belongs to the open field. */
export const formField = (name: string, schedule: BillingSchedule) =>
  name === 'period'
    ? ({ monthly: 'month', term: 'termId', once: 'schedule' } as const)[schedule]
    : name;

/** Whole classes at once: choose, look at every invoice before it exists, then issue. */
export function BatchPage() {
  const t = useTranslations('Finance.bill');
  const invoices = useTranslations('Finance.invoices');
  const common = useTranslations('Common');
  const query = useFinanceOptions();
  return (
    <>
      <BackLink href="/finance/invoices">{invoices('back')}</BackLink>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(options) => <BatchForm options={options} />}
      </QueryView>
    </>
  );
}

function BatchForm({ options }: { options: FinanceOptions }) {
  const t = useTranslations('Finance.bill');
  const localized = useLocalized();
  const named = useNamed();
  const refusal = useRefusal('Finance.errors');
  const active = options.years.find(({ status }) => status === 'active');
  const form = useForm<Values>({
    resolver: zodResolver(schema) as unknown as Resolver<Values>,
    defaultValues: {
      yearId: active?.id ?? '',
      classIds: [],
      sectionId: null,
      categoryIds: options.categories.filter(({ kind }) => kind === 'tuition').map(({ id }) => id),
      schedule: 'monthly',
      month: options.today.slice(0, 7),
      termId: null,
      dueOn: '',
    },
  });
  const [yearId, classIds] = useWatch({ control: form.control, name: ['yearId', 'classIds'] });
  const [shown, setShown] = useState<{
    plan: InvoiceBatchPlan;
    preview: InvoiceBatchPreview;
  } | null>(null);
  const [batch, setBatch] = useState<InvoiceBatch | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const sections =
    classIds.length === 1
      ? (options.classes.find(({ id }) => id === classIds[0])?.sections ?? [])
      : [];

  const look = form.handleSubmit(async (values) => {
    setProblem(null);
    const { schedule, month, termId, ...rest } = values;
    const plan: InvoiceBatchPlan = {
      ...rest,
      sectionId: sections.some(({ id }) => id === rest.sectionId) ? rest.sectionId : null,
      period: {
        schedule,
        month: schedule === 'monthly' ? month : null,
        termId: schedule === 'term' ? termId : null,
      },
    };
    try {
      setShown({ plan, preview: await service.previewBatch(plan) });
    } catch (error) {
      setShown(null);
      setProblem(refusal(error));
      for (const [field, message] of Object.entries(toProblem(error).fields)) {
        form.setError(formField(field, schedule) as keyof Values, { type: 'server', message });
      }
    }
  });

  if (batch) return <Issued batch={batch} />;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card>
        <FormProvider {...form}>
          <form
            noValidate
            onSubmit={look}
            // What was shown belongs to the old choice.
            onChange={() => setShown(null)}
            className="grid gap-5 p-4 md:p-6"
          >
            {problem ? <Alert live tone="danger" title={problem} /> : null}
            <SelectField
              name="yearId"
              label={t('year')}
              required
              options={named(
                options.years.filter(({ status }) => status === 'active' || status === 'upcoming'),
              )}
              onChoose={() => setShown(null)}
            />
            <ChecksField
              name="classIds"
              label={t('classes')}
              options={options.classes.map(({ id, name }) => ({
                value: id,
                label: localized(name),
              }))}
            />
            {sections.length > 0 ? (
              <SelectField
                name="sectionId"
                label={t('section')}
                noneLabel={t('allSections')}
                options={named(sections)}
                onChoose={() => setShown(null)}
              />
            ) : null}
            <ChecksField
              name="categoryIds"
              label={t('categories')}
              options={options.categories
                .filter(({ status }) => status === 'active')
                .map(({ id, name }) => ({ value: id, label: localized(name) }))}
            />
            <PeriodFields options={options} yearId={yearId} />
            <DateField name="dueOn" label={t('dueOn')} min={options.today} />
            <Button
              type="submit"
              size="lg"
              variant={shown ? 'secondary' : 'primary'}
              loading={form.formState.isSubmitting}
              className="sm:justify-self-start"
            >
              <Eye aria-hidden />
              {t('preview')}
            </Button>
          </form>
        </FormProvider>
      </Card>
      {shown ? <Preview {...shown} onIssued={setBatch} /> : <Hint />}
    </div>
  );
}

function Hint() {
  const t = useTranslations('Finance.bill');
  return (
    <Card>
      <StateMessage icon={Eye} title={t('hint')} description={t('hintBody')} />
    </Card>
  );
}

function Preview({
  plan,
  preview,
  onIssued,
}: {
  plan: InvoiceBatchPlan;
  preview: InvoiceBatchPreview;
  onIssued: (batch: InvoiceBatch) => void;
}) {
  const t = useTranslations('Finance.bill');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const money = useMoney();
  const refusal = useRefusal('Finance.errors');
  const keyFor = useSubmissionKey();
  const [asking, setAsking] = useState(false);
  const issue = useChange(() => service.issueBatch({ ...plan, submissionKey: keyFor(plan) }));
  const reasons = Map.groupBy(preview.skipped, ({ reason }) => reason);
  const count = preview.ready.length;
  return (
    <Card>
      <CardHeader title={t('ready', { count })} description={t('readyBody')} />
      <TotalsLine
        items={[
          [t('gross'), money(preview.grossMinor)],
          [t('adjusted'), money(preview.adjustedMinor)],
          [t('billed'), money(preview.billedMinor)],
        ]}
      />
      {[...reasons].map(([reason, rows]) => (
        <p key={reason} className="px-4 pt-3 text-label text-ink-secondary md:px-6">
          {t(`skipped.${reason}`, { count: rows.length })}
        </p>
      ))}
      {count > 0 ? (
        <>
          <ul
            aria-label={t('list')}
            tabIndex={0}
            className="mt-3 max-h-96 divide-y divide-line overflow-y-auto border-y border-line focus-visible:-outline-offset-2"
          >
            {preview.ready.map(({ student, billedMinor, adjustedMinor }) => (
              <li
                key={student.id}
                className="flex items-baseline justify-between gap-4 px-4 py-2 md:px-6"
              >
                <span>
                  {localized(student.name)}
                  <span className="block text-caption text-ink-muted">
                    {student.institutionalId}
                  </span>
                </span>
                <span className="text-right tabular-nums">
                  {money(billedMinor)}
                  {adjustedMinor > 0 ? (
                    <span className="block text-caption text-ink-muted">
                      {t('less', { amount: money(adjustedMinor) })}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
          <div className="px-4 py-4 md:px-6">
            <Button
              size="lg"
              className="max-sm:w-full"
              onClick={() => {
                issue.reset();
                setAsking(true);
              }}
            >
              <ReceiptText aria-hidden />
              {t('issue', { count })}
            </Button>
          </div>
        </>
      ) : (
        <StateMessage icon={CircleCheck} title={t('nobody')} description={t('nobodyBody')} />
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('confirmTitle', { count })}
        description={t('confirmBody', { amount: money(preview.billedMinor) })}
        confirmLabel={t('confirm')}
        cancelLabel={common('cancel')}
        loading={issue.isPending}
        onConfirm={() => issue.mutate(undefined, { onSuccess: onIssued })}
      >
        {issue.error ? <Alert live tone="danger" title={refusal(issue.error)} /> : null}
      </ConfirmDialog>
    </Card>
  );
}

function Issued({ batch }: { batch: InvoiceBatch }) {
  const t = useTranslations('Finance.bill');
  const money = useMoney();
  return (
    <Card>
      <StateMessage
        role="status"
        icon={CircleCheck}
        title={t('issued', { count: batch.created })}
        description={t('issuedBody', { amount: money(batch.billedMinor) })}
        action={
          <Button asChild>
            <Link href="/finance/invoices?status=open">{t('see')}</Link>
          </Button>
        }
      />
    </Card>
  );
}
