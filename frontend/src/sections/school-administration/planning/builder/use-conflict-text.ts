'use client';

import { useTranslations } from 'next-intl';
import type { ScheduleConflict } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { useWeekdays } from '@/shared/records/use-weekdays';

/** Turns a conflict into a sentence, and into the place it happens at. */
export function useConflictText() {
  const t = useTranslations('Planning.conflicts');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const weekdays = useWeekdays();
  return (conflict: ScheduleConflict) => {
    const { code, person, subject, count, limit, other, weekday, startsAt, endsAt } = conflict;
    // Without a number, the other lessons lie outside the part of the school this person sees.
    const hidden = code === 'cover_overlap' && count === null;
    const text = t(hidden ? 'cover_overlap_hidden' : code, {
      person: person ? localized(person) : t('someone'),
      subject: subject ? localized(subject) : t('lesson'),
      count: format.number(count ?? 0),
      limit: format.number(limit ?? 0),
      other: other
        ? t('otherLesson', { subject: localized(other.subject), section: localized(other.section) })
        : t('hiddenLesson'),
    });
    const where = [
      weekday === null ? null : weekdays[weekday],
      startsAt && endsAt ? dates.hours(startsAt, endsAt) : null,
    ]
      .filter(Boolean)
      .join(', ');
    return { text, where };
  };
}
