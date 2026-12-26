'use client';

import { useTranslations } from 'next-intl';
import type { Placement } from '@/api/types';
import { useLocalized } from '@/i18n/localized';

/** Where a student sits, in the words a school uses: "Class 9, Science, Section B". */
export function usePlaceText() {
  const records = useTranslations('Records');
  const localized = useLocalized();
  return {
    class: ({ class: level, group, section }: Placement) =>
      [
        localized(level.name),
        group && localized(group.name),
        records('sectionNamed', { name: localized(section.name) }),
      ]
        .filter(Boolean)
        .join(', '),
    where: ({ shift, campus }: Placement) => `${localized(shift.name)}, ${localized(campus.name)}`,
  };
}
