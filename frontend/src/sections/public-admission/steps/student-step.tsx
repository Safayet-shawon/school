'use client';

import { useTranslations } from 'next-intl';
import type { ApplicationField, PublicAdmission } from '@/api/types';
import { Alert } from '@/design-system/components/states';
import { env } from '@/config/env';
import {
  BothLanguages,
  DateField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { ruleFor } from '../form-rules';

/** Only what the school asks for appears here. */
export function StudentStep({ admission }: { admission: PublicAdmission }) {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  const common = useTranslations('Common');
  const words = useRecordWords();
  const asks = (field: ApplicationField) => ruleFor(admission, field) !== 'hidden';
  const needs = (field: ApplicationField) => ruleFor(admission, field) === 'required';
  return (
    <>
      {env.apiMode === 'mock' ? (
        <Alert tone="warning" title={records('demoTitle')}>
          {t('demoForm')}
        </Alert>
      ) : null}
      <BothLanguages
        name="student.name"
        label={records('studentName')}
        hint={t('nameHint')}
        ownFirst
      />
      <TwoColumns>
        <DateField name="student.dateOfBirth" label={records('dateOfBirth')} />
      </TwoColumns>
      {asks('gender') ? (
        <RadioField
          name="student.gender"
          label={records('gender')}
          required={needs('gender')}
          columns="sm:grid-cols-3"
          options={words.genders}
        />
      ) : null}
      {asks('previous_institution') ? (
        <TextField
          name="student.previousInstitution"
          label={records('previousInstitution')}
          required={needs('previous_institution')}
        />
      ) : null}
      {asks('address') ? (
        <TextAreaField
          name="student.address"
          label={records('address')}
          required={needs('address')}
        />
      ) : null}
      <TwoColumns>
        {asks('student_phone') ? (
          <TextField
            name="student.phone"
            type="tel"
            label={records('studentPhone')}
            required={needs('student_phone')}
          />
        ) : null}
        {asks('blood_group') ? (
          <SelectField
            name="student.bloodGroup"
            label={
              <>
                {records('bloodGroup')}
                {needs('blood_group') ? null : (
                  <span className="ml-1.5 font-normal text-ink-muted">{common('optional')}</span>
                )}
              </>
            }
            required={needs('blood_group')}
            options={words.bloodGroups}
          />
        ) : null}
        {asks('religion') ? (
          <TextField
            name="student.religion"
            label={records('religion')}
            required={needs('religion')}
          />
        ) : null}
        {asks('nationality') ? (
          <TextField
            name="student.nationality"
            label={records('nationality')}
            required={needs('nationality')}
          />
        ) : null}
      </TwoColumns>
    </>
  );
}
