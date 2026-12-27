'use client';

import { useTranslations } from 'next-intl';
import type { AttendanceBasis, AttendanceTally } from '@/api/types';
import { useFormat } from '@/i18n/use-format';

/** Percentages come with one decimal, as the API rounds them. Nothing counted means no figure. */
export function usePercent() {
  const format = useFormat();
  return (percent: number | null) =>
    percent === null
      ? '—'
      : `${format.number(percent, { minimumFractionDigits: 0, maximumFractionDigits: 1 })}%`;
}

/** What is counted: the basis itself, the days of one student, or the students of one day. */
type Unit = AttendanceBasis | 'own' | 'students';

export const unitOfOne = (basis: AttendanceBasis): Unit => (basis === 'day' ? 'own' : basis);

/** The figure and, beside it, what it was worked out from. */
export function TallyFigure({ tally, basis }: { tally: AttendanceTally; basis: Unit }) {
  const t = useTranslations('Teaching.reports');
  const percent = usePercent();
  if (tally.percent === null) {
    return <span className="text-ink-muted">{t('nothingCounted')}</span>;
  }
  return (
    <span>
      <span className="font-semibold tabular-nums">{percent(tally.percent)}</span>
      <span className="block text-caption text-ink-muted">
        {t(`of_${basis}`, { attended: tally.attended, counted: tally.counted })}
      </span>
    </span>
  );
}

/** Present, absent, late and excused as plain numbers. */
export function TallyCounts({ tally }: { tally: AttendanceTally }) {
  const t = useTranslations('Teaching.status');
  const format = useFormat();
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
      {(['present', 'absent', 'late', 'excused'] as const).map((status) => (
        <div key={status}>
          <dt className="text-label text-ink-secondary">{t(status)}</dt>
          <dd className="text-heading font-semibold tabular-nums">
            {format.number(tally[status])}
          </dd>
        </div>
      ))}
    </dl>
  );
}
