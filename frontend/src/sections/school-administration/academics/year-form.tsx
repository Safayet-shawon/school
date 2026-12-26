'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, DateField, TextField, TwoColumns } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, day, endsAfterStart, shortCode } from '../kit/schemas';

const schema = z
  .object({ name: bothLanguages(), code: shortCode(), startsOn: day(), endsOn: day() })
  .check(endsAfterStart());
const blank = { name: { en: '', bn: '' }, code: '', startsOn: '', endsOn: '' };

export function YearForm({ filters: _, ...props }: RecordFormProps<'years'>) {
  const t = useTranslations('Admin.years');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <RecordFormShell
      {...props}
      resource="years"
      title={t(props.record ? 'edit' : 'add')}
      description={props.record ? undefined : t('newBody')}
      schema={schema}
      blank={blank}
      nameOf={(row) => localized(row.name)}
    >
      <BothLanguages name="name" label={words('name')} />
      <TextField
        name="code"
        label={words('code')}
        hint={words('codeHint', { example: '2027' })}
        required
        className="sm:max-w-xs"
      />
      <TwoColumns>
        <DateField name="startsOn" label={words('startsOn')} />
        <DateField name="endsOn" label={words('endsOn')} />
      </TwoColumns>
    </RecordFormShell>
  );
}
