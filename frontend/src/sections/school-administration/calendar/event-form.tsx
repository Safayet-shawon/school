'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import type { CalendarEventInput } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, DateField, SelectField, TextAreaField, TwoColumns } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, choice, day, endsAfterStart, optionalText } from '../kit/schemas';
import { WithReference } from '../kit/with-reference';
import { eventCategories } from './event-rules';

const schema = z
  .object({
    yearId: choice(),
    title: bothLanguages(),
    details: optionalText(500),
    category: z.enum(eventCategories),
    startsOn: day(),
    endsOn: day(),
  })
  .check(endsAfterStart());

export function EventForm({ filters, ...props }: RecordFormProps<'events'>) {
  const t = useTranslations('Admin.calendar');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <WithReference>
      {(reference, lookup) => {
        const start = filters.startsOn ?? '';
        // A day chosen in the month view decides which year it belongs to.
        const year = reference.years.find(
          (item) => start && (item.startsOn ?? '') <= start && (item.endsOn ?? '') >= start,
        );
        return (
          <RecordFormShell
            {...props}
            resource="events"
            title={t(props.record ? 'edit' : 'add')}
            schema={schema}
            blank={{
              yearId: filters.yearId ?? year?.id ?? reference.activeYearId ?? '',
              title: { en: '', bn: '' },
              details: '',
              category: eventCategories.find((item) => item === filters.category) ?? 'event',
              startsOn: start,
              endsOn: start,
            }}
            nameOf={(row) => localized(row.title)}
          >
            <BothLanguages name="title" label={t('name')} />
            <TwoColumns>
              <Category />
              <SelectField
                name="yearId"
                label={words('year')}
                required
                options={lookup.options('years', { keep: props.record?.yearId })}
              />
              <DateField name="startsOn" label={words('startsOn')} />
              <DateField name="endsOn" label={words('endsOn')} />
            </TwoColumns>
            <TextAreaField name="details" label={t('details')} />
          </RecordFormShell>
        );
      }}
    </WithReference>
  );
}

function Category() {
  const t = useTranslations('Admin.calendar');
  const words = useTranslations('Admin.common');
  const { control } = useFormContext<CalendarEventInput>();
  const category = useWatch({ control, name: 'category' });
  return (
    <SelectField
      name="category"
      label={words('category')}
      hint={category === 'examination' ? t('examHint') : undefined}
      required
      options={eventCategories.map((value) => ({ value, label: t(`cat_${value}`) }))}
    />
  );
}
