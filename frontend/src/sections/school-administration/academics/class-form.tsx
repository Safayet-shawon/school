'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, ChecksField, NumberField, TextField, TwoColumns } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, ids, shortCode, whole } from '../kit/schemas';
import { WithReference } from '../kit/with-reference';

const schema = z.object({
  name: bothLanguages(),
  code: shortCode(),
  level: whole(0, 30),
  groupIds: ids(),
});

export function ClassForm({ filters: _, ...props }: RecordFormProps<'classes'>) {
  const t = useTranslations('Admin.classes');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <WithReference>
      {(_reference, lookup) => (
        <RecordFormShell
          {...props}
          resource="classes"
          title={t(props.record ? 'edit' : 'add')}
          schema={schema}
          blank={{ name: { en: '', bn: '' }, code: '', level: 1, groupIds: [] }}
          nameOf={(row) => localized(row.name)}
        >
          <BothLanguages name="name" label={words('name')} />
          <TwoColumns>
            <TextField
              name="code"
              label={words('code')}
              hint={words('codeHint', { example: 'C9' })}
              required
            />
            <NumberField name="level" label={t('level')} hint={t('levelHint')} min={0} max={30} />
          </TwoColumns>
          <ChecksField
            name="groupIds"
            label={t('groups')}
            hint={t('groupsHint')}
            options={lookup.options('groups')}
            empty={t('noGroups')}
          />
        </RecordFormShell>
      )}
    </WithReference>
  );
}
