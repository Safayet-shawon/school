'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { get, useFieldArray, useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import type { ShiftInput } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { FieldError } from '@/design-system/components/field';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { BothLanguages, TextField, TimeField, TwoColumns } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, shortCode, time } from '../kit/schemas';
import { useErrorText } from '../kit/use-error-text';

const schema = z
  .object({
    name: bothLanguages(),
    code: shortCode(),
    startsAt: time(),
    endsAt: time(),
    attendanceSessions: z.array(
      z.object({ name: bothLanguages(), opensAt: time(), closesAt: time() }).check(
        z.refine((value) => !value.opensAt || !value.closesAt || value.closesAt > value.opensAt, {
          error: 'time_range',
          path: ['closesAt'],
        }),
      ),
    ),
  })
  .check(
    z.refine((value) => !value.startsAt || !value.endsAt || value.endsAt > value.startsAt, {
      error: 'time_range',
      path: ['endsAt'],
    }),
  );

const blank = {
  name: { en: '', bn: '' },
  code: '',
  startsAt: '',
  endsAt: '',
  attendanceSessions: [{ name: { en: 'Roll call', bn: 'হাজিরা' }, opensAt: '', closesAt: '' }],
};
const most = 4;

export function ShiftForm({ filters: _, ...props }: RecordFormProps<'shifts'>) {
  const t = useTranslations('Admin.shifts');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <RecordFormShell
      {...props}
      resource="shifts"
      title={t(props.record ? 'edit' : 'add')}
      schema={schema}
      blank={blank}
      nameOf={(row) => localized(row.name)}
    >
      <BothLanguages name="name" label={words('name')} />
      <TextField
        name="code"
        label={words('code')}
        hint={words('codeHint', { example: 'M' })}
        required
        className="sm:max-w-xs"
      />
      <TwoColumns>
        <TimeField name="startsAt" label={t('startsAt')} />
        <TimeField name="endsAt" label={t('endsAt')} />
      </TwoColumns>
      <AttendanceTimes />
    </RecordFormShell>
  );
}

function AttendanceTimes() {
  const t = useTranslations('Admin.shifts');
  const format = useFormat();
  const words = useErrorText();
  const { control, formState } = useFormContext<ShiftInput>();
  const { fields, append, remove } = useFieldArray({ control, name: 'attendanceSessions' });
  const error = get(formState.errors, 'attendanceSessions') as { message?: string } | undefined;
  return (
    <section aria-label={t('attendance')} className="border-t border-line pt-5">
      <h3 className="text-lead font-semibold">{t('attendance')}</h3>
      <p className="text-label text-ink-secondary">{t('attendanceBody')}</p>
      <FieldError message={words(error?.message)} />
      <ul className="mt-3 grid gap-3">
        {fields.map((field, index) => {
          const number = format.number(index + 1);
          return (
            <li key={field.id} className="rounded-card border border-line p-4">
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-label font-semibold">{t('attendanceNumber', { number })}</h4>
                {fields.length > 1 ? (
                  <IconButton
                    label={t('removeAttendance', { number })}
                    onClick={() => remove(index)}
                  >
                    <Trash2 aria-hidden />
                  </IconButton>
                ) : null}
              </div>
              <div className="grid gap-4">
                <BothLanguages name={`attendanceSessions.${index}.name`} label={words('name')} />
                <TwoColumns>
                  <TimeField name={`attendanceSessions.${index}.opensAt`} label={t('opensAt')} />
                  <TimeField name={`attendanceSessions.${index}.closesAt`} label={t('closesAt')} />
                </TwoColumns>
              </div>
            </li>
          );
        })}
      </ul>
      {fields.length < most ? (
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => append({ name: { en: '', bn: '' }, opensAt: '', closesAt: '' })}
        >
          <Plus aria-hidden />
          {t('addAttendance')}
        </Button>
      ) : null}
    </section>
  );
}
