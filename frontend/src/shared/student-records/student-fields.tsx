'use client';

import { useTranslations } from 'next-intl';
import type { ApplicationField, FieldRule } from '@/api/types';
import {
  BothLanguages,
  DateField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { useRecordWords } from './use-record-words';

/** What a record says about a student. The same questions for a family and for the office. */
export function StudentFields({
  prefix = '',
  rule,
  nameHint,
  ownFirst,
}: {
  /** Where the answers stand in the form, for example "student.". */
  prefix?: string;
  rule: (field: ApplicationField) => FieldRule;
  nameHint?: string;
  ownFirst?: boolean;
}) {
  const records = useTranslations('Records');
  const common = useTranslations('Common');
  const words = useRecordWords();
  const asks = (field: ApplicationField) => rule(field) !== 'hidden';
  const needs = (field: ApplicationField) => rule(field) === 'required';
  return (
    <>
      <BothLanguages
        name={`${prefix}name`}
        label={records('studentName')}
        hint={nameHint}
        ownFirst={ownFirst}
      />
      <TwoColumns>
        <DateField name={`${prefix}dateOfBirth`} label={records('dateOfBirth')} />
      </TwoColumns>
      {asks('gender') ? (
        <RadioField
          name={`${prefix}gender`}
          label={records('gender')}
          required={needs('gender')}
          columns="sm:grid-cols-3"
          options={words.genders}
        />
      ) : null}
      {asks('previous_institution') ? (
        <TextField
          name={`${prefix}previousInstitution`}
          label={records('previousInstitution')}
          required={needs('previous_institution')}
        />
      ) : null}
      {asks('address') ? (
        <TextAreaField
          name={`${prefix}address`}
          label={records('address')}
          required={needs('address')}
        />
      ) : null}
      <TwoColumns>
        {asks('student_phone') ? (
          <TextField
            name={`${prefix}phone`}
            type="tel"
            label={records('studentPhone')}
            required={needs('student_phone')}
          />
        ) : null}
        {asks('blood_group') ? (
          <SelectField
            name={`${prefix}bloodGroup`}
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
            name={`${prefix}religion`}
            label={records('religion')}
            required={needs('religion')}
          />
        ) : null}
        {asks('nationality') ? (
          <TextField
            name={`${prefix}nationality`}
            label={records('nationality')}
            required={needs('nationality')}
          />
        ) : null}
      </TwoColumns>
    </>
  );
}
