'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { useFormContext } from 'react-hook-form';
import type { DocumentType, Gender, PublicAdmission, Relationship } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { FieldError } from '@/design-system/components/field';
import { useLocalized } from '@/i18n/localized';
import { useDigits } from '@/i18n/use-format';
import { latinDigits } from '@/shared/digits';
import { Facts } from '@/shared/forms/facts';
import { CheckField } from '@/shared/forms/fields';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { steps, type ApplyValues, type Step } from '../form-rules';

/** Everything once more in one place, each part with a way back to it. */
export function ReviewStep({
  admission,
  onChange,
}: {
  admission: PublicAdmission;
  onChange: (place: number) => void;
}) {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const words = useRecordWords();
  const dates = useDates();
  const digits = useDigits();
  const errorText = useErrorText();
  const { getValues, formState } = useFormContext<ApplyValues>();
  const consentError = useId();
  const { accurate, privacy } = formState.errors.declaration ?? {};
  const { choice, student, guardians, primary, documents } = getValues();
  const offer = admission.offers.find((item) => item.class.id === choice.classId);
  const place = offer?.choices.find(
    (item) =>
      (item.group?.id ?? null) === choice.groupId &&
      item.shift.id === choice.shiftId &&
      item.campus.id === choice.campusId,
  );

  const part = (step: Step, items: readonly (readonly [string, ReactNode])[]) => (
    <Card key={step}>
      <CardHeader
        title={t(`step_${step}`)}
        action={
          <Button
            variant="secondary"
            size="sm"
            aria-label={t('changeStep', { step: t(`step_${step}`) })}
            onClick={() => onChange(steps.indexOf(step))}
          >
            {t('change')}
          </Button>
        }
      />
      <div className="px-4 pb-3 md:px-6">
        <Facts items={items.filter(([, value]) => value)} />
      </div>
    </Card>
  );

  return (
    <>
      {part('choice', [
        [records('year'), localized(admission.year.name)],
        [records('class'), offer && localized(offer.class.name)],
        [records('group'), place?.group && localized(place.group.name)],
        [records('shift'), place && localized(place.shift.name)],
        [records('campus'), place && localized(place.campus.name)],
      ])}
      {part('student', [
        [
          records('studentName'),
          <span key="name">
            <span className="block">{student.name.bn}</span>
            <span className="block">{student.name.en}</span>
          </span>,
        ],
        [records('dateOfBirth'), student.dateOfBirth && dates.date(student.dateOfBirth)],
        [records('gender'), student.gender && words.gender(student.gender as Gender)],
        [records('previousInstitution'), student.previousInstitution],
        [records('address'), student.address],
        [records('studentPhone'), digits(latinDigits(student.phone))],
        [records('bloodGroup'), student.bloodGroup],
        [records('religion'), student.religion],
        [records('nationality'), student.nationality],
      ])}
      {part(
        'guardians',
        guardians.map((guardian, index) => [
          guardian.relationship
            ? words.relationship(guardian.relationship as Relationship)
            : records('guardian'),
          <span key={index}>
            {localized(guardian.name)}
            <span className="block text-label font-normal text-ink-secondary">
              {digits(latinDigits(guardian.phone))}
              {index === primary && guardians.length > 1 ? `, ${records('firstContact')}` : ''}
            </span>
          </span>,
        ]),
      )}
      {admission.documents.length > 0
        ? part(
            'documents',
            admission.documents.map(({ kind }) => {
              const file = documents[kind];
              return [
                words.document(kind),
                file ? words.file(file.type as DocumentType, file.size) : records('notGiven'),
              ];
            }),
          )
        : null}
      <Card className="px-4 py-3 md:px-6">
        <CheckField name="declaration.accurate" label={t('accurate')} errorId={consentError} />
        <CheckField name="declaration.privacy" label={t('privacy')} errorId={consentError} />
        <FieldError id={consentError} message={errorText(accurate?.message ?? privacy?.message)} />
      </Card>
    </>
  );
}
