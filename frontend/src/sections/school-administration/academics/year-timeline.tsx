'use client';

import { useTranslations } from 'next-intl';
import type { AcademicYear, Term } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '../kit/use-dates';
import { useReferenceQuery } from '../kit/queries';

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/** The year as one line: its months, its terms, and where today falls. */
export function YearTimeline({ year, terms }: { year: AcademicYear; terms: readonly Term[] }) {
  const t = useTranslations('Admin.years');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const today = useReferenceQuery().data?.today;
  const start = dayNumber(year.startsOn);
  const length = dayNumber(year.endsOn) - start + 1;
  const at = (day: string) => ((dayNumber(day) - start) / length) * 100;

  if (terms.length === 0) return <p className="text-ink-secondary">{t('noTerms')}</p>;

  const months: Date[] = [];
  const cursor = new Date(`${year.startsOn.slice(0, 7)}-01T12:00:00Z`);
  while (cursor <= new Date(`${year.endsOn}T12:00:00Z`)) {
    months.push(new Date(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  // Terms of a session run beside those of the whole year, so each gets a line of its own.
  const lines = [...new Set(terms.map((term) => term.sessionId))].map((id) =>
    terms.filter((term) => term.sessionId === id),
  );
  const marked = today && today >= year.startsOn && today <= year.endsOn ? at(today) : null;

  return (
    <figure aria-label={t('timeline')} className="relative pt-1">
      {marked === null ? null : (
        <span
          aria-hidden
          className="absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-sun"
          style={{ left: `${marked}%` }}
        />
      )}
      <ul className="grid gap-1.5">
        {lines.map((line) => (
          <li key={line[0]!.id} className="relative h-12">
            <ul>
              {line.map((term) => (
                <li
                  key={term.id}
                  title={`${localized(term.name)}, ${dates.range(term.startsOn, term.endsOn)}`}
                  className="absolute inset-y-0 grid content-center overflow-hidden rounded-control border border-line bg-primary-soft px-2.5"
                  style={{
                    left: `${at(term.startsOn)}%`,
                    width: `${at(term.endsOn) - at(term.startsOn) + 100 / length}%`,
                  }}
                >
                  <span className="truncate text-label font-semibold text-primary">
                    {localized(term.name)}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <ol aria-hidden className="mt-1.5 flex border-t border-line pt-1">
        {months.map((month) => (
          <li
            key={month.toISOString()}
            className="flex-1 truncate text-center text-caption text-ink-muted"
          >
            <span className="sm:hidden">
              {format.dateTime(month, { month: 'narrow', timeZone: 'UTC' })}
            </span>
            <span className="max-sm:hidden">
              {format.dateTime(month, { month: 'short', timeZone: 'UTC' })}
            </span>
          </li>
        ))}
      </ol>
      {marked === null ? null : (
        <figcaption className="mt-1.5 flex items-center gap-1.5 text-caption text-ink-secondary">
          <span aria-hidden className="h-3 w-0.5 bg-sun" />
          {t('todayMark')}: {dates.date(today!)}
        </figcaption>
      )}
    </figure>
  );
}
