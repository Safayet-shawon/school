'use client';

import { useTranslations } from 'next-intl';
import type { InvigilationDuty } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { SessionLine } from './schedule-items';

/** Somebody's own duties, the next one first. Only published ones ever get here. */
export function DutyList({ duties }: { duties: readonly InvigilationDuty[] }) {
  const t = useTranslations('Examinations.teacher');
  const localized = useLocalized();
  if (duties.length === 0) {
    return <p className="px-4 pt-1 pb-5 text-ink-secondary md:px-6">{t('noDuties')}</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {duties.map((duty) => (
        <li key={duty.id} className="px-4 py-3 md:px-6">
          <SessionLine item={duty.session} place={localized(duty.room.name)} />
        </li>
      ))}
    </ul>
  );
}
