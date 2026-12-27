'use client';

import { CopyPlus, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Controller, get, useFieldArray, useFormContext } from 'react-hook-form';
import { periodsService } from '@/api/services/planning';
import type { AcademicReference, PeriodTemplate, Weekday } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Checkbox } from '@/design-system/components/choice';
import { Disclosure } from '@/design-system/components/collapsible';
import { FieldError } from '@/design-system/components/field';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import {
  BothLanguages,
  NumberField,
  SelectField,
  TimeField,
  TwoColumns,
} from '@/shared/forms/fields';
import { useErrorText } from '@/shared/forms/use-error-text';
import { FormDrawer } from '@/shared/records/form-drawer';
import type { Lookup } from '@/shared/records/reference';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { weekdaysFrom } from '@/shared/school-time';
import {
  nextPeriod,
  periodKinds,
  templateSchema,
  usualName,
  type TemplateValues,
} from './template-rules';

interface TemplateFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reference: AcademicReference;
  lookup: Lookup;
  /** The plan to change, or to start a copy from. */
  template: PeriodTemplate | null;
  copy: boolean;
}

export function TemplateForm({
  open,
  onOpenChange,
  reference,
  lookup,
  template,
  copy,
}: TemplateFormProps) {
  const t = useTranslations('Planning.periods');
  const { weekend, weekStartsOn } = useWorkspace().institution;
  const save = useChange((values: TemplateValues) =>
    template && !copy
      ? periodsService.updateTemplate(template.id, { ...values, version: template.version })
      : periodsService.createTemplate(values),
  );
  const days = weekdaysFrom(weekStartsOn).filter((day) => !weekend.includes(day));
  const values: TemplateValues = template
    ? {
        name: copy
          ? { en: `${template.name.en} (2)`, bn: `${template.name.bn} (২)` }
          : template.name,
        yearId: template.yearId,
        shiftId: template.shiftId,
        campusId: template.campusId,
        days: template.days,
      }
    : {
        name: { en: '', bn: '' },
        yearId: reference.activeYearId ?? '',
        shiftId: '',
        campusId: null,
        days: [{ weekdays: days, periods: [nextPeriod([], 'lesson')] }],
      };
  return (
    <FormDrawer<TemplateValues>
      open={open}
      onOpenChange={onOpenChange}
      title={t(!template ? 'newTemplate' : copy ? 'copyTemplate' : 'editTemplate')}
      description={t('templateBody')}
      schema={templateSchema}
      values={values}
      onSubmit={async (next) => {
        await save.mutateAsync(next);
        toast.success(t('templateSaved'));
      }}
    >
      <BothLanguages name="name" label={t('name')} />
      <TwoColumns>
        <SelectField
          name="yearId"
          label={t('year')}
          required
          options={lookup.options('years', { keep: template?.yearId })}
        />
        <SelectField
          name="shiftId"
          label={t('shift')}
          required
          options={lookup.options('shifts', { keep: template?.shiftId })}
        />
      </TwoColumns>
      {reference.campuses.length > 1 ? (
        <SelectField
          name="campusId"
          label={t('campus')}
          noneLabel={t('everyCampus')}
          options={lookup.options('campuses', { keep: template?.campusId })}
        />
      ) : null}
      <Days days={days} />
    </FormDrawer>
  );
}

function Days({ days }: { days: readonly Weekday[] }) {
  const t = useTranslations('Planning.periods');
  const { control, getValues, watch } = useFormContext<TemplateValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'days' });
  const used = watch('days').flatMap((day) => day.weekdays);
  return (
    <div className="grid gap-4">
      {fields.map((field, index) => (
        <Day
          key={field.id}
          index={index}
          days={days}
          onRemove={fields.length > 1 ? () => remove(index) : undefined}
        />
      ))}
      <Button
        variant="secondary"
        disabled={fields.length >= limits.dayGroups}
        onClick={() =>
          append({
            weekdays: days.filter((day) => !used.includes(day)),
            periods: structuredClone(getValues('days').at(-1)?.periods ?? []),
          })
        }
      >
        <CopyPlus aria-hidden />
        {t('otherDays')}
      </Button>
      <p className="text-caption text-ink-muted">{t('otherDaysHint')}</p>
    </div>
  );
}

function Day({
  index,
  days,
  onRemove,
}: {
  index: number;
  days: readonly Weekday[];
  onRemove?: () => void;
}) {
  const t = useTranslations('Planning.periods');
  const words = useErrorText();
  const long = useWeekdays();
  const { control, getValues, formState } = useFormContext<TemplateValues>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: `days.${index}.periods`,
    keyName: 'key',
  });
  const errors = get(formState.errors, `days.${index}`) as
    | {
        weekdays?: { message?: string };
        periods?: { message?: string; root?: { message?: string } };
      }
    | undefined;
  const full = fields.length >= limits.periods;
  const add = (kind: 'lesson' | 'break') =>
    append(nextPeriod(getValues(`days.${index}.periods`), kind));
  return (
    <section
      aria-labelledby={`day-${index}`}
      className="rounded-card border border-line bg-canvas p-3 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id={`day-${index}`} className="font-semibold">
          {t('dayGroup')}
        </h3>
        {onRemove ? (
          <IconButton label={t('removeDays')} onClick={onRemove}>
            <Trash2 aria-hidden />
          </IconButton>
        ) : null}
      </div>
      <Controller
        control={control}
        name={`days.${index}.weekdays`}
        render={({ field }) => (
          <div
            role="group"
            aria-labelledby={`day-${index}`}
            className="grid grid-cols-2 gap-x-4 sm:grid-cols-3"
          >
            {days.map((day) => (
              <Checkbox
                key={day}
                label={long[day]}
                checked={field.value.includes(day)}
                onCheckedChange={(checked) =>
                  field.onChange(
                    checked === true
                      ? [...field.value, day].sort((a, b) => a - b)
                      : field.value.filter((item) => item !== day),
                  )
                }
              />
            ))}
          </div>
        )}
      />
      <FieldError message={words(errors?.weekdays?.message)} />
      <ol className="mt-3 grid gap-2">
        {fields.map((field, at) => (
          <Period
            key={field.key}
            path={`days.${index}.periods.${at}`}
            onRemove={() => remove(at)}
          />
        ))}
      </ol>
      <FieldError message={words(errors?.periods?.message ?? errors?.periods?.root?.message)} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" disabled={full} onClick={() => add('lesson')}>
          <Plus aria-hidden />
          {t('addPeriod')}
        </Button>
        <Button variant="secondary" size="sm" disabled={full} onClick={() => add('break')}>
          <Plus aria-hidden />
          {t('addBreak')}
        </Button>
      </div>
      {full ? (
        <p role="status" className="mt-2 text-caption text-ink-muted">
          {words('too_many_periods')}
        </p>
      ) : null}
    </section>
  );
}

function Period({
  path,
  onRemove,
}: {
  path: `days.${number}.periods.${number}`;
  onRemove: () => void;
}) {
  const t = useTranslations('Planning.periods');
  const format = useFormat();
  const { watch, getValues, setValue, formState } = useFormContext<TemplateValues>();
  const kind = watch(`${path}.kind`);
  const number = watch(`${path}.number`);
  const name = watch(`${path}.name`);
  const label =
    kind === 'lesson'
      ? t('periodNumber', { number: format.number(number ?? 0) })
      : name.en || t(`kind_${kind}`);
  return (
    <li className="rounded-control border border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-label font-semibold">{label}</p>
        <IconButton label={t('removePeriod', { name: label })} onClick={onRemove}>
          <Trash2 aria-hidden />
        </IconButton>
      </div>
      <div className="grid grid-cols-2 items-start gap-3">
        <TimeField name={`${path}.startsAt`} label={t('startsAt')} />
        <TimeField name={`${path}.endsAt`} label={t('endsAt')} />
      </div>
      <Disclosure
        title={t('more')}
        triggerClassName="mt-1 text-label text-ink-secondary"
        // A refused name must not hide behind a closed line.
        defaultOpen={Boolean(get(formState.errors, `${path}.name`)) || kind === 'other'}
      >
        <div className="grid gap-3 pb-1">
          <div className="grid grid-cols-2 items-start gap-3">
            <SelectField
              name={`${path}.kind`}
              label={t('kind')}
              required
              options={periodKinds.map((value) => ({ value, label: t(`kind_${value}`) }))}
              onChoose={(value) => {
                const next = periodKinds.find((item) => item === value) ?? 'lesson';
                const day = path.replace(/\.\d+$/, '') as `days.${number}.periods`;
                const highest = Math.max(0, ...getValues(day).map((item) => item.number ?? 0));
                const free = next === 'lesson' ? (number ?? highest + 1) : null;
                setValue(`${path}.number`, free);
                setValue(`${path}.name`, usualName(next, free));
              }}
            />
            {kind === 'lesson' ? (
              <NumberField name={`${path}.number`} label={t('number')} min={1} max={20} />
            ) : null}
          </div>
          <BothLanguages name={`${path}.name`} label={t('shownAs')} />
        </div>
      </Disclosure>
    </li>
  );
}
