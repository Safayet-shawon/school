'use client';

import { Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { get, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { staffService as service } from '@/api/services/staff';
import type { EmployeeSalary, PayComponent, SalaryInput, SalaryRevision } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Input } from '@/design-system/components/input';
import { Field, FieldError } from '@/design-system/components/field';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { SelectField, TextAreaField } from '@/shared/forms/fields';
import { choice, text } from '@/shared/forms/schemas';
import { useErrorText } from '@/shared/forms/use-error-text';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from '@/shared/staff/parts';
import { usePayComponents, useSalary, useStaffKeys } from '@/shared/staff/queries';

/** The salary with everything it has been. A new one starts with a month and never rewrites one. */
export function SalaryTab({ employeeId }: { employeeId: string }) {
  const query = useSalary(employeeId);
  return (
    <QueryView query={query} loading={<LoadingCard />}>
      {(salary) => <Salary salary={salary} />}
    </QueryView>
  );
}

function Salary({ salary }: { salary: EmployeeSalary }) {
  const t = useTranslations('Hr.salary');
  const monthName = useMonthName();
  const [form, setForm] = useState({ round: 0, open: false });
  const { current, revisions } = salary;
  const components = usePayComponents().data?.items;
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader
          title={t('current')}
          description={current ? t('from', { month: monthName(current.month) }) : undefined}
          action={
            salary.may.change ? (
              <Button
                variant="secondary"
                disabled={!components}
                onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
              >
                <Pencil aria-hidden />
                {t(current ? 'change' : 'set')}
              </Button>
            ) : null
          }
        />
        <div className="px-4 pb-5 md:px-6">
          {current ? <Amounts row={current} /> : <p className="text-ink-secondary">{t('none')}</p>}
          <p className="mt-4 flex items-start gap-2 text-label text-ink-secondary">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t(salary.own ? 'own' : 'private')}
          </p>
        </div>
      </Card>
      <Card>
        <CardHeader title={t('history')} description={t('historyBody')} />
        {revisions.length === 0 ? (
          <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('none')}</p>
        ) : (
          <ol className="divide-y divide-line border-t border-line">
            {revisions.map((row) => (
              <Revision
                key={row.id}
                row={row}
                now={row.id === current?.id}
                later={current ? row.month > current.month : true}
              />
            ))}
          </ol>
        )}
      </Card>
      {form.round > 0 && components ? (
        <SalaryForm
          key={form.round}
          salary={salary}
          components={components}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
        />
      ) : null}
    </div>
  );
}

function Revision({ row, now, later }: { row: SalaryRevision; now: boolean; later: boolean }) {
  const t = useTranslations('Hr.salary');
  const money = useMoney();
  const localized = useLocalized();
  const monthName = useMonthName();
  const moment = useMoment();
  return (
    <li className="px-4 py-3.5 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2 font-semibold">
          {t('from', { month: monthName(row.month) })}
          {now ? <Badge tone="success">{t('inUse')}</Badge> : null}
          {!now && later ? <Badge tone="info">{t('coming')}</Badge> : null}
        </span>
        <span className="font-semibold tabular-nums">{money(row.grossMinor)}</span>
      </div>
      <p className="text-label wrap-anywhere text-ink-secondary">
        {row.reason} · {localized(row.setBy)}, {moment(row.setAt)}
      </p>
    </li>
  );
}

function Amounts({ row }: { row: SalaryRevision }) {
  const t = useTranslations('Hr.salary');
  const money = useMoney();
  const localized = useLocalized();
  const line = (key: string, name: string, minor: number, strong = false) => (
    <div key={key} className="flex items-baseline justify-between gap-4 py-2">
      <dt className={strong ? 'font-semibold' : ''}>{name}</dt>
      <dd className={`tabular-nums ${strong ? 'text-lead font-semibold' : ''}`}>{money(minor)}</dd>
    </div>
  );
  const of = (kind: 'allowance' | 'deduction') => row.lines.filter((item) => item.kind === kind);
  return (
    <dl className="divide-y divide-line">
      {line('base', t('base'), row.baseMinor)}
      {of('allowance').map((item) =>
        line(item.component.id, localized(item.component.name), item.amountMinor),
      )}
      {line('gross', t('gross'), row.grossMinor, true)}
      {of('deduction').map((item) =>
        line(item.component.id, localized(item.component.name), -item.amountMinor),
      )}
      {line('net', t('net'), row.netMinor, true)}
    </dl>
  );
}

interface Values {
  month: string;
  baseMinor: string;
  lines: { componentId: string; amountMinor: string }[];
  reason: string;
}
const schema = z.object({
  month: z.string().check(z.regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'required')),
  baseMinor: taka(),
  lines: z.array(z.object({ componentId: choice(), amountMinor: taka() })),
  reason: text(500),
});

/** The boxes hold taka under the names of the API, so a refusal finds the box it means. */
function SalaryForm({
  salary,
  components,
  open,
  onOpenChange,
}: {
  salary: EmployeeSalary;
  components: readonly PayComponent[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Hr.salary');
  const keyFor = useSubmissionKey();
  const keys = useStaffKeys();
  const { employee, earliestMonth, version } = salary;
  const last = salary.revisions[0];
  const save = useChange(
    (body: SalaryInput) => service.setSalary(employee.id, body),
    keys.salary(employee.id),
  );
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t(last ? 'change' : 'set')}
      description={t('changeBody')}
      schema={schema}
      values={{
        month: earliestMonth,
        baseMinor: last ? plainTaka(last.baseMinor) : '',
        lines: (last?.lines ?? []).map((line) => ({
          componentId: line.component.id,
          amountMinor: plainTaka(line.amountMinor),
        })),
        reason: '',
      }}
      onSubmit={(values) => {
        const facts = {
          version,
          month: values.month,
          baseMinor: parseTaka(values.baseMinor)!,
          lines: values.lines.map(({ componentId, amountMinor }) => ({
            componentId,
            amountMinor: parseTaka(amountMinor)!,
          })),
          reason: values.reason,
        };
        return save
          .mutateAsync({ ...facts, submissionKey: keyFor(facts) })
          .then(() => toast.success(t('saved')));
      }}
    >
      <SalaryFields
        components={components}
        known={(last?.lines ?? []).map(({ component }) => component.id)}
        earliest={earliestMonth}
      />
    </FormDrawer>
  );
}

function SalaryFields({
  components,
  known,
  earliest,
}: {
  components: readonly PayComponent[];
  known: readonly string[];
  earliest: string;
}) {
  const t = useTranslations('Hr.salary');
  const localized = useLocalized();
  const money = useMoney();
  const monthName = useMonthName();
  const words = useErrorText();
  const { control, register, formState } = useFormContext<Values>();
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const base = useWatch<Values, 'baseMinor'>({ name: 'baseMinor' });
  const lines = useWatch<Values, 'lines'>({ name: 'lines' });
  const kindOf = (id: string) => components.find((row) => row.id === id)?.kind;
  const sum = (kind: PayComponent['kind']) =>
    lines
      .filter(({ componentId }) => kindOf(componentId) === kind)
      .reduce((total, { amountMinor }) => total + (parseTaka(amountMinor) ?? 0), 0);
  const gross = (parseTaka(base) ?? 0) + sum('allowance');
  const problem = get(formState.errors, 'lines') as
    { message?: string; root?: { message?: string } } | undefined;
  return (
    <>
      <Field
        label={t('month')}
        hint={t('earliest', { month: monthName(earliest) })}
        error={words(formState.errors.month?.message)}
        required
      >
        <Input type="month" min={earliest} {...register('month')} />
      </Field>
      <MoneyField name="baseMinor" label={t('base')} required />
      <fieldset className="grid gap-3">
        <legend className="mb-2 font-semibold">{t('parts')}</legend>
        {fields.map((row, index) => (
          <div key={row.id} className="grid gap-3 rounded-control border border-line p-3">
            <div className="flex items-start gap-2">
              <SelectField
                name={`lines.${index}.componentId`}
                label={t('part')}
                required
                className="min-w-0 flex-1"
                options={components
                  .filter(({ id, status }) => status === 'active' || known.includes(id))
                  .map(({ id, name, kind }) => ({
                    value: id,
                    label: `${localized(name)} (${t(kind)})`,
                  }))}
              />
              <IconButton
                type="button"
                className="mt-7"
                label={t('remove', { number: index + 1 })}
                onClick={() => remove(index)}
              >
                <Trash2 aria-hidden />
              </IconButton>
            </div>
            <MoneyField name={`lines.${index}.amountMinor`} label={t('amount')} required />
          </div>
        ))}
        <FieldError message={words(problem?.root?.message ?? problem?.message)} />
        <Button
          type="button"
          variant="secondary"
          className="justify-self-start"
          onClick={() => append({ componentId: '', amountMinor: '' })}
        >
          <Plus aria-hidden />
          {t('addPart')}
        </Button>
      </fieldset>
      <dl aria-live="polite" className="grid grid-cols-2 gap-3 rounded-control bg-canvas p-4">
        <div>
          <dt className="text-label text-ink-secondary">{t('gross')}</dt>
          <dd className="text-lead font-semibold tabular-nums">{money(gross)}</dd>
        </div>
        <div>
          <dt className="text-label text-ink-secondary">{t('net')}</dt>
          <dd className="text-lead font-semibold tabular-nums">
            {money(gross - sum('deduction'))}
          </dd>
        </div>
      </dl>
      <TextAreaField name="reason" label={t('reason')} hint={t('reasonHint')} required most={500} />
    </>
  );
}
