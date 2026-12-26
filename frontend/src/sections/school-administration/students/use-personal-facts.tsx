'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { ApplicantDetails } from '@/api/types';
import { useDigits } from '@/i18n/use-format';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { useDates } from '../kit/use-dates';

/** What is written down about a student. Questions nobody answered are left out. */
export function usePersonalFacts() {
  const records = useTranslations('Records');
  const words = useRecordWords();
  const dates = useDates();
  const digits = useDigits();
  return (person: ApplicantDetails) => {
    const rows: (readonly [string, ReactNode] | null)[] = [
      [
        records('studentName'),
        <span key="name" className="block sm:text-right">
          <span className="block">{person.name.bn}</span>
          <span className="block">{person.name.en}</span>
        </span>,
      ],
      [records('dateOfBirth'), dates.date(person.dateOfBirth)],
      person.gender ? [records('gender'), words.gender(person.gender)] : null,
      person.bloodGroup ? [records('bloodGroup'), person.bloodGroup] : null,
      person.religion ? [records('religion'), person.religion] : null,
      person.nationality ? [records('nationality'), person.nationality] : null,
      person.previousInstitution
        ? [records('previousInstitution'), person.previousInstitution]
        : null,
      person.phone ? [records('studentPhone'), digits(person.phone)] : null,
      person.address
        ? [
            records('address'),
            <span key="address" className="block max-w-md sm:text-right">
              {person.address}
            </span>,
          ]
        : null,
    ];
    return rows.filter((row) => row !== null);
  };
}
