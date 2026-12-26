'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFieldArray, useFormContext } from 'react-hook-form';
import type { ApplicationField, PublicAdmission } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { useFormat } from '@/i18n/use-format';
import { BothLanguages, SelectField, TextField, TwoColumns } from '@/shared/forms/fields';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { emptyGuardian, maxGuardians, ruleFor, type ApplyValues } from '../form-rules';

export function GuardiansStep({ admission }: { admission: PublicAdmission }) {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  const format = useFormat();
  const words = useRecordWords();
  const { control, watch, setValue } = useFormContext<ApplyValues>();
  const list = useFieldArray({ control, name: 'guardians' });
  const [guardians, primary] = watch(['guardians', 'primary']);
  const asks = (field: ApplicationField) => ruleFor(admission, field) !== 'hidden';
  const needs = (field: ApplicationField) => ruleFor(admission, field) === 'required';
  const several = list.fields.length > 1;
  const title = (index: number) => t('guardianNumber', { number: format.number(index + 1) });

  return (
    <>
      {list.fields.map((row, index) => (
        <Card key={row.id} aria-labelledby={`${row.id}-title`} className="px-4 py-5 md:px-6">
          <div className="mb-4 flex min-h-10 items-center justify-between gap-4">
            <h2 id={`${row.id}-title`} className="text-heading font-semibold">
              {several ? title(index) : records('guardian')}
            </h2>
            {several ? (
              <IconButton
                label={t('removeGuardian', { number: format.number(index + 1) })}
                onClick={() => {
                  list.remove(index);
                  // The first contact stays the same person, wherever that person now stands.
                  if (index === primary) setValue('primary', 0);
                  else if (index < primary) setValue('primary', primary - 1);
                }}
              >
                <Trash2 aria-hidden />
              </IconButton>
            ) : null}
          </div>
          <div className="grid gap-5">
            <BothLanguages name={`guardians.${index}.name`} label={records('name')} ownFirst />
            <TwoColumns>
              <SelectField
                name={`guardians.${index}.relationship`}
                label={records('relationship')}
                required
                options={words.relationships}
              />
              <TextField
                name={`guardians.${index}.phone`}
                type="tel"
                inputMode="tel"
                label={records('phone')}
                hint={t('phoneHint')}
                required
              />
              {asks('guardian_email') ? (
                <TextField
                  name={`guardians.${index}.email`}
                  type="email"
                  label={records('email')}
                  required={needs('guardian_email')}
                />
              ) : null}
              {asks('guardian_occupation') ? (
                <TextField
                  name={`guardians.${index}.occupation`}
                  label={records('occupation')}
                  required={needs('guardian_occupation')}
                />
              ) : null}
            </TwoColumns>
          </div>
        </Card>
      ))}
      {list.fields.length < maxGuardians ? (
        <Button
          variant="secondary"
          size="lg"
          className="justify-self-start max-sm:w-full"
          onClick={() => list.append(emptyGuardian)}
        >
          <Plus aria-hidden />
          {t('addGuardian')}
        </Button>
      ) : null}
      {several ? (
        <Card className="px-4 py-5 md:px-6">
          <fieldset>
            <legend id="first-contact" className="mb-2 text-label font-semibold">
              {t('whoFirst')}
            </legend>
            <RadioCards
              aria-labelledby="first-contact"
              className="sm:grid-cols-2"
              value={String(primary)}
              onValueChange={(value) => setValue('primary', Number(value), { shouldDirty: true })}
              options={guardians.map((guardian, index) => ({
                value: String(index),
                label: guardian.name.bn || guardian.name.en || title(index),
              }))}
            />
          </fieldset>
        </Card>
      ) : null}
    </>
  );
}
