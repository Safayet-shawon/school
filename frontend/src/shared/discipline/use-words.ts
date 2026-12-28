'use client';

import { useTranslations } from 'next-intl';
import type { CaseEvent, DisciplineCaseSummary, ScheduledLesson } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';

/** Phrases that several screens about discipline share. */
export function useDisciplineWords() {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const level = (value: number) => t('level', { level: format.number(value) });
  return {
    level,
    place: ({ section, subject }: Pick<DisciplineCaseSummary, 'section' | 'subject'>) =>
      [localized(section.name), subject ? localized(subject.name) : null]
        .filter(Boolean)
        .join(', '),
    lesson: (lesson: ScheduledLesson) =>
      `${localized(lesson.subject.name)}, ${dates.date(lesson.date)}, ${dates.clock(lesson.startsAt)}`,
    /** One side of a change, in the words the page uses for it everywhere else. */
    value: (field: CaseEvent['changes'][number]['field'], value: string | null) => {
      if (value === null) return t('nothing');
      switch (field) {
        case 'level':
          return level(Number(value));
        case 'due':
          return dates.date(value);
        case 'time': {
          const [day, clock] = value.split(' ');
          return `${dates.date(day!)}, ${dates.clock(clock!)}`;
        }
        case 'category':
          return t(`category.${value}` as 'category.other');
        case 'state':
          return t(`caseState.${value}` as 'caseState.open');
        case 'result':
          return t(`result.${value}` as 'result.completed');
        default:
          return value;
      }
    },
  };
}
