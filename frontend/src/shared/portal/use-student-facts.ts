'use client';

import { useTranslations } from 'next-intl';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { usePlaceText } from '../student-records/use-place-text';
import { useOwnRecord } from './queries';

/** Name, class and roll from the official record, for headings and for paper. */
export function useStudentFacts() {
  const records = useTranslations('Records');
  const localized = useLocalized();
  const format = useFormat();
  const place = usePlaceText();
  const record = useOwnRecord().data;
  const enrollment = record?.enrollment ?? null;
  return {
    name: record ? localized(record.name) : null,
    institutionalId: record?.institutionalId ?? null,
    place: enrollment ? place.class(enrollment.placement) : null,
    roll: enrollment ? records('rollNamed', { roll: format.number(enrollment.roll) }) : null,
  };
}
