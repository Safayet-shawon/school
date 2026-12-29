'use client';

import { useTranslations } from 'next-intl';
import { get, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { staffService as service } from '@/api/services/staff';
import type { Employee, StaffScheduleInput, StaffShiftDay } from '@/api/types';
import { FieldError } from '@/design-system/components/field';
import { toast } from '@/design-system/components/toast';
import { useWorkspace } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { CheckField, DateField, TextAreaField, TimeField } from '@/shared/forms/fields';
import { day, optionalText } from '@/shared/forms/schemas';
import { useErrorText } from '@/shared/forms/use-error-text';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { weekdaysFrom } from '@/shared/school-time';
import { placed } from '@/shared/staff/placed';
import { useStaffKeys } from '@/shared/staff/queries';

interface Row {
  weekday: StaffShiftDay['weekday'];
  on: boolean;
  startsAt: string;
  endsAt: string;
}
interface Values {
  from: string;
  days: Row[];
  note: string;
}

const needsTime = (key: 'startsAt' | 'endsAt') =>
  z.refine<Row>((row) => !row.on || /^\d{2}:\d{2}$/.test(row[key]), {
    error: 'required',
    path: [key],
  });
const schema = z.object({
  from: day(),
  days: z
    .array(
      z
        .object({
          weekday: z.custom<Row['weekday']>(),
          on: z.boolean(),
          startsAt: z.string(),
          endsAt: z.string(),
        })
        .check(needsTime('startsAt'), needsTime('endsAt')),
    )
    .check(z.refine((days) => days.some(({ on }) => on), 'required')),
  note: optionalText(500),
});

export function ScheduleForm({
  employee,
  today,
  open,
  onOpenChange,
}: {
  employee: Employee;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Hr.employee');
  const { weekStartsOn } = useWorkspace().institution;
  const keyFor = useSubmissionKey();
  const keys = useStaffKeys();
  const save = useChange(
    (body: StaffScheduleInput) => service.setSchedule(employee.id, body),
    keys.employee(employee.id),
  );
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('newSchedule')}
      description={t('scheduleBody')}
      schema={schema}
      values={{
        from: today,
        days: weekdaysFrom(weekStartsOn).map((weekday) => {
          const duty = employee.schedule?.days.find((row) => row.weekday === weekday);
          return {
            weekday,
            on: Boolean(duty),
            startsAt: duty?.startsAt ?? '09:00',
            endsAt: duty?.endsAt ?? '17:00',
          };
        }),
        note: '',
      }}
      onSubmit={async (values) => {
        const rows = values.days.flatMap(({ on }, index) => (on ? [index] : []));
        const facts = {
          version: employee.version,
          from: values.from,
          days: rows.map((index) => {
            const { weekday, startsAt, endsAt } = values.days[index]!;
            return { weekday, startsAt, endsAt };
          }),
          note: values.note,
        };
        try {
          await save.mutateAsync({ ...facts, submissionKey: keyFor(facts) });
        } catch (error) {
          throw placed(error, 'days', rows);
        }
        toast.success(t('scheduleSaved'));
      }}
    >
      <DateField name="from" label={t('validFrom')} />
      <Days />
      <TextAreaField name="note" label={t('note')} most={500} />
    </FormDrawer>
  );
}

function Days() {
  const t = useTranslations('Hr.employee');
  const names = useWeekdays();
  const words = useErrorText();
  const { formState } = useFormContext<Values>();
  const days = useWatch<Values, 'days'>({ name: 'days' });
  const error = get(formState.errors, 'days') as
    { message?: string; root?: { message?: string } } | undefined;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-semibold">{t('dutyDays')}</legend>
      {days.map((row, index) => (
        <div
          key={row.weekday}
          className="grid items-start gap-x-4 rounded-control border border-line px-3 py-1.5 sm:grid-cols-[9rem_minmax(0,1fr)]"
        >
          <CheckField name={`days.${index}.on`} label={names[row.weekday]!} />
          {row.on ? (
            <div className="grid grid-cols-2 gap-3 pb-2">
              <TimeField name={`days.${index}.startsAt`} label={t('starts')} />
              <TimeField
                name={`days.${index}.endsAt`}
                label={t('ends')}
                hint={
                  row.startsAt && row.endsAt && row.endsAt <= row.startsAt
                    ? t('endsNextDay')
                    : undefined
                }
              />
            </div>
          ) : (
            <p className="py-2.5 text-ink-secondary max-sm:hidden">{t('dayOff')}</p>
          )}
        </div>
      ))}
      <FieldError message={words(error?.root?.message ?? error?.message)} />
    </fieldset>
  );
}
