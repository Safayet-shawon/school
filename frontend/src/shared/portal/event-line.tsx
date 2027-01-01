'use client';

import { CalendarDays, CalendarOff, FileCheck, Flag, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OwnCalendarEvent } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '../forms/use-dates';

const looks: Record<
  OwnCalendarEvent['category'],
  readonly ['neutral' | 'info' | 'success' | 'warning', LucideIcon]
> = {
  event: ['info', CalendarDays],
  holiday: ['success', CalendarOff],
  closure: ['success', CalendarOff],
  examination: ['warning', FileCheck],
  important_date: ['neutral', Flag],
};

/** One event, in the calendar and on the start page. */
export function EventLine({ row }: { row: OwnCalendarEvent }) {
  const t = useTranslations('Portal.calendar');
  const localized = useLocalized();
  const dates = useDates();
  const [tone, icon] = looks[row.category];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      <div className="min-w-0">
        <p className="font-semibold">{localized(row.title)}</p>
        <p className="text-label text-ink-secondary">{dates.range(row.startsOn, row.endsOn)}</p>
      </div>
      <Badge tone={tone} icon={icon}>
        {t(row.category)}
      </Badge>
    </div>
  );
}
