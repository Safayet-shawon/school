'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { get, useFieldArray, useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import type { StaffCorrectionInput, StaffDay } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { FieldError } from '@/design-system/components/field';
import { toast } from '@/design-system/components/toast';
import { useSubmissionKey } from '@/shared/discipline/queries';
import {
  CheckField,
  ChecksField,
  SelectField,
  TextAreaField,
  TimeField,
} from '@/shared/forms/fields';
import { ids, text, time } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useClock } from './parts';

interface Values {
  additions: { time: string; nextDay: boolean; direction: 'in' | 'out' }[];
  ignored: string[];
  reason: string;
}

const most = 4;
const schema = z.object({
  additions: z.array(
    z.object({ time: time(), nextDay: z.boolean(), direction: z.enum(['in', 'out']) }),
  ),
  ignored: ids(),
  reason: text(500),
});

/**
 * Asks for a day to be put right. What the devices sent stays in sight: a wrong punch is left out
 * and a missing one is added, each as its own line, and somebody else decides about it.
 */
export function CorrectionForm({
  day,
  open,
  onOpenChange,
  send,
}: {
  day: StaffDay;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  send: (body: StaffCorrectionInput) => Promise<unknown>;
}) {
  const t = useTranslations('Hr.correction');
  const dates = useDates();
  const keyFor = useSubmissionKey();
  const missing = day.issues.includes('missing_in') ? 'in' : 'out';
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('title')}
      description={t('about', { date: dates.date(day.date) })}
      schema={schema}
      submitLabel={t('send')}
      values={{
        additions: [
          {
            time: '',
            nextDay: Boolean(day.shift?.overnight && missing === 'out'),
            direction: missing,
          },
        ],
        ignored: [],
        reason: '',
      }}
      onSubmit={(values) => {
        const facts = { date: day.date, ...values };
        return send({ ...facts, submissionKey: keyFor(facts) }).then(() =>
          toast.success(t('sent')),
        );
      }}
    >
      <Fields day={day} />
    </FormDrawer>
  );
}

function Fields({ day }: { day: StaffDay }) {
  const t = useTranslations('Hr.correction');
  const words = useErrorText();
  const clock = useClock();
  const { control, formState } = useFormContext<Values>();
  const { fields, append, remove } = useFieldArray({ control, name: 'additions' });
  const said = (name: string) =>
    words((get(formState.errors, name) as { message?: string } | undefined)?.message);
  const standing = day.punches.filter(({ ignored }) => !ignored);
  return (
    <>
      <FieldError message={said('date') ?? said('employeeId')} />
      <fieldset className="grid gap-4">
        <legend className="mb-2 font-semibold">{t('add')}</legend>
        {fields.map((row, index) => (
          <div
            key={row.id}
            className="grid gap-x-3 gap-y-2 rounded-control border border-line p-3 sm:grid-cols-2"
          >
            <SelectField
              name={`additions.${index}.direction`}
              label={t('direction')}
              required
              options={(['in', 'out'] as const).map((value) => ({ value, label: t(value) }))}
            />
            <TimeField name={`additions.${index}.time`} label={t('time')} />
            <CheckField name={`additions.${index}.nextDay`} label={t('nextDay')} />
            <div className="text-right">
              <IconButton
                type="button"
                label={t('removeRow', { number: index + 1 })}
                onClick={() => remove(index)}
              >
                <Trash2 aria-hidden />
              </IconButton>
            </div>
          </div>
        ))}
        <FieldError message={said('additions')} />
        {fields.length < most ? (
          <Button
            type="button"
            variant="secondary"
            className="justify-self-start"
            onClick={() => append({ time: '', nextDay: false, direction: 'out' })}
          >
            <Plus aria-hidden />
            {t('addRow')}
          </Button>
        ) : null}
      </fieldset>
      {standing.length > 0 ? (
        <ChecksField
          name="ignored"
          label={t('ignore')}
          hint={t('ignoreHint')}
          options={standing.map((punch) => ({
            value: punch.id,
            label: `${t(punch.direction)}, ${clock(punch.at, day.date)}`,
          }))}
        />
      ) : null}
      <TextAreaField name="reason" label={t('reason')} hint={t('reasonHint')} required most={500} />
    </>
  );
}
