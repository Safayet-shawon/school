'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import type { SubjectInput } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { BothLanguages, NumberField, SelectField, TextField, TwoColumns } from '../kit/fields';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, shortCode, whole } from '../kit/schemas';
import { subjectCategories } from './subject-rules';

const formats = ['theory', 'practical', 'both'] as const;
const schema = z.object({
  name: bothLanguages(),
  code: shortCode(),
  category: z.enum(subjectCategories, 'required'),
  format: z.enum(formats),
  theoryMarks: whole(0, 1000),
  practicalMarks: whole(0, 1000),
});

export function SubjectForm({ filters, ...props }: RecordFormProps<'subjects'>) {
  const t = useTranslations('Admin.subjects');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <RecordFormShell
      {...props}
      resource="subjects"
      title={t(props.record ? 'edit' : 'add')}
      schema={schema}
      blank={{
        name: { en: '', bn: '' },
        code: '',
        category: subjectCategories.find((item) => item === filters.category),
        format: 'theory',
        theoryMarks: 100,
        practicalMarks: 0,
      }}
      nameOf={(row) => localized(row.name)}
    >
      <BothLanguages name="name" label={words('name')} />
      <TwoColumns>
        <TextField
          name="code"
          label={words('code')}
          hint={words('codeHint', { example: 'BAN1' })}
          required
        />
        <SelectField
          name="category"
          label={words('category')}
          required
          options={subjectCategories.map((value) => ({ value, label: t(`cat_${value}`) }))}
        />
      </TwoColumns>
      <Marks />
    </RecordFormShell>
  );
}

function Marks() {
  const t = useTranslations('Admin.subjects');
  const { control, setValue } = useFormContext<SubjectInput>();
  const format = useWatch({ control, name: 'format' });
  return (
    <>
      <SelectField
        name="format"
        label={t('format')}
        required
        className="sm:max-w-xs"
        options={formats.map((value) => ({ value, label: t(`format_${value}`) }))}
        onChoose={(value) => {
          if (value === 'theory') setValue('practicalMarks', 0);
          if (value === 'practical') setValue('theoryMarks', 0);
        }}
      />
      <TwoColumns>
        {format === 'practical' ? null : (
          <NumberField name="theoryMarks" label={t('theoryMarks')} min={0} max={1000} />
        )}
        {format === 'theory' ? null : (
          <NumberField name="practicalMarks" label={t('practicalMarks')} min={0} max={1000} />
        )}
      </TwoColumns>
    </>
  );
}
