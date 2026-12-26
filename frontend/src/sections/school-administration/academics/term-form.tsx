'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, DateField, SelectField, TextField, TwoColumns } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, choice, day, endsAfterStart, maybe, shortCode } from '../kit/schemas';
import { WithReference } from '../kit/with-reference';

const kinds = ['term', 'semester'] as const;
const schema = z
  .object({
    yearId: choice(),
    sessionId: maybe(),
    kind: z.enum(kinds),
    name: bothLanguages(),
    code: shortCode(),
    startsOn: day(),
    endsOn: day(),
  })
  .check(endsAfterStart());

export function TermForm({ filters, ...props }: RecordFormProps<'terms'>) {
  const t = useTranslations('Admin.terms');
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
            resource="terms"
            title={t(props.record ? 'edit' : 'add')}
            description={lookup.name(yearId)}
            schema={schema}
            blank={{
              yearId,
              sessionId: null,
              kind: 'term',
              name: { en: '', bn: '' },
              code: '',
              startsOn: '',
              endsOn: '',
            }}
            nameOf={(row) => localized(row.name)}
          >
            <BothLanguages name="name" label={words('name')} />
            <TwoColumns>
              <SelectField
                name="kind"
                label={t('kind')}
                required
                options={kinds.map((value) => ({ value, label: t(`kind_${value}`) }))}
              />
              <TextField
                name="code"
                label={words('code')}
                hint={words('codeHint', { example: 'T1' })}
                required
              />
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
            <SelectField
              name="sessionId"
              label={t('session')}
              noneLabel={t('wholeYear')}
              options={lookup.options('sessions', {
                keep: props.record?.sessionId,
                where: (item) => item.yearId === yearId,
              })}
            />
          </RecordFormShell>
        );
      }}
    </WithReference>
  );
}
