'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, ChecksField, DateField, TextField, TwoColumns } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, choice, day, endsAfterStart, ids, shortCode } from '../kit/schemas';
import { WithReference } from '../kit/with-reference';

const schema = z
  .object({
    yearId: choice(),
    name: bothLanguages(),
    code: shortCode(),
    startsOn: day(),
    endsOn: day(),
    classIds: ids(),
  })
  .check(endsAfterStart());

export function SessionForm({ filters, ...props }: RecordFormProps<'sessions'>) {
  const t = useTranslations('Admin.sessions');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <WithReference>
      {(reference, lookup) => {
        const yearId = props.record?.yearId ?? filters.yearId ?? '';
        const year = reference.years.find((item) => item.id === yearId);
        return (
          <RecordFormShell
            {...props}
            resource="sessions"
            title={t(props.record ? 'edit' : 'add')}
            description={t('description')}
            schema={schema}
            blank={{
              yearId,
              name: { en: '', bn: '' },
              code: '',
              startsOn: '',
              endsOn: '',
              classIds: [],
            }}
            nameOf={(row) => localized(row.name)}
          >
            <BothLanguages name="name" label={words('name')} />
            <TextField
              name="code"
              label={words('code')}
              hint={words('codeHint', { example: 'HSC-26' })}
              required
              className="sm:max-w-xs"
            />
            <TwoColumns>
              <DateField
                name="startsOn"
                label={words('startsOn')}
                min={year?.startsOn}
                max={year?.endsOn}
              />
              <DateField
                name="endsOn"
                label={words('endsOn')}
                min={year?.startsOn}
                max={year?.endsOn}
              />
            </TwoColumns>
            <ChecksField name="classIds" label={t('classes')} options={lookup.options('classes')} />
          </RecordFormShell>
        );
      }}
    </WithReference>
  );
}
