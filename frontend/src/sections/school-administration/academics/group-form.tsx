'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, TextField } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, shortCode } from '../kit/schemas';

const schema = z.object({ name: bothLanguages(), code: shortCode() });

export function GroupForm({ filters: _, ...props }: RecordFormProps<'groups'>) {
  const t = useTranslations('Admin.groups');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <RecordFormShell
      {...props}
      resource="groups"
      title={t(props.record ? 'edit' : 'add')}
      schema={schema}
      blank={{ name: { en: '', bn: '' }, code: '' }}
      nameOf={(row) => localized(row.name)}
    >
      <BothLanguages name="name" label={words('name')} />
      <TextField
        name="code"
        label={words('code')}
        hint={words('codeHint', { example: 'SCI' })}
        required
        className="sm:max-w-xs"
      />
    </RecordFormShell>
  );
}
