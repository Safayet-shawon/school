'use client';

import { CalendarDays, Clock, DoorOpen, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ExamScheduleItem } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '@/shared/forms/use-dates';

/** One sitting of an examination: what, when, for whom and where. */
export function SessionLine({
  item,
  withExam = true,
  withDate = true,
  place,
}: {
  item: ExamScheduleItem;
  withExam?: boolean;
  withDate?: boolean;
  /** Shown instead of all rooms, for somebody who only goes to one of them. */
  place?: string;
}) {
  const t = useTranslations('Examinations.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const names = (rows: readonly { name: Parameters<typeof localized>[0] }[]) =>
    rows.map(({ name }) => localized(name)).join('; ');
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold">{localized(item.subject.name)}</span>
        <span className="text-ink-secondary">{localized(item.class.name)}</span>
        {item.published ? null : <Badge tone="neutral">{t('draftOnly')}</Badge>}
      </p>
      {withExam ? (
        <p className="text-label text-ink-secondary">{localized(item.exam.name)}</p>
      ) : null}
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-label text-ink-secondary [&_svg]:size-4 [&>span]:inline-flex [&>span]:items-center [&>span]:gap-1.5">
        {withDate ? (
          <span>
            <CalendarDays aria-hidden />
            {dates.date(item.date)}
          </span>
        ) : null}
        <span>
          <Clock aria-hidden />
          {dates.hours(item.startsAt, item.endsAt)}
        </span>
        <span>
          <UsersRound aria-hidden />
          {names(item.sections)}
        </span>
        <span>
          <DoorOpen aria-hidden />
          {place ?? (item.rooms.length > 0 ? names(item.rooms) : t('noRoomYet'))}
        </span>
      </p>
    </div>
  );
}

export function SessionList({
  items,
  empty,
  withExam,
}: {
  items: readonly ExamScheduleItem[];
  empty: string;
  withExam?: boolean;
}) {
  if (items.length === 0) {
    return <p className="px-4 pb-5 text-ink-secondary md:px-6">{empty}</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <li key={`${item.exam.id}-${item.sessionId}`} className="px-4 py-3 md:px-6">
          <SessionLine item={item} withExam={withExam} />
        </li>
      ))}
    </ul>
  );
}
