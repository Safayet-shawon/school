'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, TextField } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, shortCode } from '../kit/schemas';

const schema = z.object({ name: bothLanguages(), code: shortCode(), address: bothLanguages() });
const blank = { name: { en: '', bn: '' }, code: '', address: { en: '', bn: '' } };

export function CampusForm({ filters: _, ...props }: RecordFormProps<'campuses'>) {
  const t = useTranslations('Admin.campuses');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <RecordFormShell
      {...props}
      resource="campuses"
      title={t(props.record ? 'edit' : 'add')}
      schema={schema}
      blank={blank}
      nameOf={(row) => localized(row.name)}
    >
      <BothLanguages name="name" label={words('name')} />
      <TextField
        name="code"
        label={words('code')}
        hint={words('codeHint', { example: 'MAIN' })}
        required
        className="sm:max-w-xs"
      />
      <BothLanguages name="address" label={t('address')} />
    </RecordFormShell>
  );
}
