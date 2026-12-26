'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, NumberField, SelectField, TextField, TwoColumns } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, choice, optionalText, shortCode, text, whole } from '../kit/schemas';
import { WithReference } from '../kit/with-reference';
import { roomCategories } from './room-rules';

const availability = ['available', 'reserved', 'maintenance'] as const;
const schema = z.object({
  name: bothLanguages(),
  code: shortCode(),
  campusId: choice(),
  building: text(),
  floor: optionalText(20),
  capacity: whole(1, 5000),
  category: z.enum(roomCategories),
  availability: z.enum(availability),
});

export function RoomForm({ filters, ...props }: RecordFormProps<'rooms'>) {
  const t = useTranslations('Admin.rooms');
  const words = useTranslations('Admin.common');
  const sections = useTranslations('Admin.sections');
  const localized = useLocalized();
  return (
    <WithReference>
      {(reference, lookup) => {
        const campuses = lookup.options('campuses', { keep: props.record?.campusId });
        return (
          <RecordFormShell
            {...props}
            resource="rooms"
            title={t(props.record ? 'edit' : 'add')}
            schema={schema}
            blank={{
              name: { en: '', bn: '' },
              code: '',
              campusId: filters.campusId ?? (campuses.length === 1 ? campuses[0]!.value : ''),
              building: '',
              floor: '',
              capacity: reference.defaultSectionCapacity,
              category: roomCategories.find((item) => item === filters.category) ?? 'classroom',
              availability: 'available',
            }}
            nameOf={(row) => localized(row.name)}
          >
            <BothLanguages name="name" label={words('name')} />
            <TwoColumns>
              <TextField
                name="code"
                label={words('code')}
                hint={words('codeHint', { example: '204' })}
                required
              />
              <SelectField
                name="category"
                label={words('category')}
                required
                options={roomCategories.map((value) => ({ value, label: t(`cat_${value}`) }))}
              />
              <SelectField name="campusId" label={sections('campus')} required options={campuses} />
              <TextField name="building" label={t('building')} required />
              <TextField name="floor" label={t('floor')} />
              <NumberField name="capacity" label={words('capacity')} min={1} max={5000} />
              <SelectField
                name="availability"
                label={t('availability')}
                required
                options={availability.map((value) => ({ value, label: t(value) }))}
              />
            </TwoColumns>
          </RecordFormShell>
        );
      }}
    </WithReference>
  );
}
