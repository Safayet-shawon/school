'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { payrollService as service } from '@/api/services/staff';
import type { AttendanceDeductionKind, PayrollLine, PayrollRun } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { useMoney } from '@/shared/finance/use-money';
import { RadioField, SelectField, TextField, TwoColumns } from '@/shared/forms/fields';
import { optionalText, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useStaffKeys } from './queries';

interface Values {
  decisions: {
    kind: AttendanceDeductionKind;
    decision: '' | 'applied' | 'waived';
    reason: string;
  }[];
  adjustments: { kind: 'addition' | 'deduction'; amountMinor: string; reason: string }[];
}

const most = 10;
const schema = z.object({
  decisions: z.array(
    z
      .object({
        kind: z.enum(['absence', 'unpaid_leave', 'late_arrivals']),
        decision: z.enum(['', 'applied', 'waived']),
        reason: optionalText(500),
      })
      .check(
        z.refine((row) => row.decision !== 'waived' || row.reason !== '', {
          error: 'required',
          path: ['reason'],
        }),
      ),
  ),
  adjustments: z.array(
    z.object({ kind: z.enum(['addition', 'deduction']), amountMinor: taka(), reason: text(500) }),
  ),
});

/** A person decides about every suggested deduction. Until then it takes nothing. */
export function PayrollReview({
  run,
  line,
  open,
  onOpenChange,
}: {
  run: PayrollRun;
  line: PayrollLine;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Hr.review');
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const keys = useStaffKeys();
  const save = useChange(
    (body: Parameters<typeof service.review>[2]) => service.review(run.id, line.employee.id, body),
    keys.run(run.id),
  );
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('title', { name: localized(line.employee.name) })}
      description={t('about')}
      schema={schema}
      values={{
        decisions: line.attendanceDeductions.map(({ kind, decision, reason }) => ({
          kind,
          decision: decision === 'proposed' ? '' : decision,
          reason,
        })),
        adjustments: line.adjustments.map(({ kind, amountMinor, reason }) => ({
          kind,
          amountMinor: plainTaka(amountMinor),
          reason,
        })),
      }}
      onSubmit={(values) => {
        const facts = {
          version: run.version,
          decisions: values.decisions.flatMap(({ kind, decision, reason }) =>
            decision ? [{ kind, decision, reason }] : [],
          ),
          adjustments: values.adjustments.map(({ kind, amountMinor, reason }) => ({
            kind,
            amountMinor: parseTaka(amountMinor)!,
            reason,
          })),
        };
        return save
          .mutateAsync({ ...facts, submissionKey: keyFor(facts) })
          .then(() => toast.success(t('saved')));
      }}
    >
      <Decisions line={line} />
      <Adjustments />
    </FormDrawer>
  );
}

function Decisions({ line }: { line: PayrollLine }) {
  const t = useTranslations('Hr.review');
  const kinds = useTranslations('Hr.deduction');
  const payroll = useTranslations('Hr.payroll');
  const money = useMoney();
  const format = useFormat();
  const chosen = useWatch<Values, 'decisions'>({ name: 'decisions' });
  if (line.attendanceDeductions.length === 0) {
    return <p className="text-ink-secondary">{t('nothingSuggested')}</p>;
  }
  return (
    <section className="grid gap-4">
      <h3 className="font-semibold">{t('suggested')}</h3>
      {line.attendanceDeductions.map((item, index) => (
        <div key={item.kind} className="grid gap-3 rounded-control border border-line p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <p className="font-semibold">{kinds(item.kind)}</p>
            <p className="font-semibold tabular-nums">{money(item.amountMinor)}</p>
          </div>
          <p className="text-label text-ink-secondary">
            {payroll('formula', {
              days: format.number(item.days),
              base: money(item.baseMinor),
              divisor: format.number(item.divisor),
            })}
          </p>
          <RadioField
            name={`decisions.${index}.decision`}
            label={t('decision')}
            required
            columns="sm:grid-cols-2"
            options={(['applied', 'waived'] as const).map((value) => ({
              value,
              label: t(value),
              hint: t(`${value}Hint`),
            }))}
          />
          <TextField
            name={`decisions.${index}.reason`}
            label={t('reason')}
            required={chosen[index]?.decision === 'waived'}
            most={500}
          />
        </div>
      ))}
    </section>
  );
}

function Adjustments() {
  const t = useTranslations('Hr.review');
  const { control } = useFormContext<Values>();
  const { fields, append, remove } = useFieldArray({ control, name: 'adjustments' });
  return (
    <section className="grid gap-4">
      <div>
        <h3 className="font-semibold">{t('adjustments')}</h3>
        <p className="text-label text-ink-secondary">{t('adjustmentsBody')}</p>
      </div>
      {fields.map((row, index) => (
        <div key={row.id} className="grid gap-3 rounded-control border border-line p-4">
          <TwoColumns>
            <SelectField
              name={`adjustments.${index}.kind`}
              label={t('kind')}
              required
              options={(['addition', 'deduction'] as const).map((value) => ({
                value,
                label: t(value),
              }))}
            />
            <MoneyField name={`adjustments.${index}.amountMinor`} label={t('amount')} required />
          </TwoColumns>
          <div className="flex items-start gap-2">
            <TextField
              name={`adjustments.${index}.reason`}
              label={t('reason')}
              hint={t('shownOnPayslip')}
              required
              most={500}
              className="flex-1"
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
        </div>
      ))}
      {fields.length < most ? (
        <Button
          type="button"
          variant="secondary"
          className="justify-self-start"
          onClick={() => append({ kind: 'addition', amountMinor: '', reason: '' })}
        >
          <Plus aria-hidden />
          {t('add')}
        </Button>
      ) : null}
    </section>
  );
}
