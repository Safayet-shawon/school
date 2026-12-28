'use client';

import { useTranslations } from 'next-intl';
import type {
  AttendanceBasis,
  AttendanceTally,
  OwnAttendanceRecord,
  OwnAttendanceRules,
} from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { StatusMark } from '../attendance/status';
import { unitOfOne, usePercent } from '../attendance/tally';
import { useDates } from '../forms/use-dates';
import { Bar } from './parts';

/** The percentage, what it was worked out from, and what the school aims for. */
export function AttendanceFigure({
  tally,
  basis,
  rules,
}: {
  tally: AttendanceTally;
  basis: AttendanceBasis;
  rules: OwnAttendanceRules;
}) {
  const t = useTranslations('Teaching.reports');
  const words = useTranslations('Portal.attendance');
  const percent = usePercent();
  const format = useFormat();
  if (tally.percent === null) {
    return <p className="text-ink-secondary">{words('nothing')}</p>;
  }
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-figure font-semibold">{percent(tally.percent)}</span>
        <span className="text-label text-ink-secondary">
          {t(`of_${unitOfOne(basis)}`, { attended: tally.attended, counted: tally.counted })}
        </span>
      </p>
      <Bar percent={tally.percent} target={rules.targetPercent} className="my-2.5" />
      <p className="text-label text-ink-secondary">
        {words(
          tally.percent >= rules.targetPercent
            ? 'reached'
            : tally.percent >= rules.minimumPercent
              ? 'belowTarget'
              : 'belowMinimum',
          {
            target: `${format.number(rules.targetPercent)}%`,
            minimum: `${format.number(rules.minimumPercent)}%`,
          },
        )}
      </p>
    </div>
  );
}

/** How the percentage is made, in the words the teachers read as well. */
export function CountingRules({
  basis,
  rules,
}: {
  basis: AttendanceBasis;
  rules: OwnAttendanceRules;
}) {
  const t = useTranslations('Teaching.reports');
  const words = useTranslations('Portal.attendance');
  return (
    <ul className="grid list-disc gap-1 pl-5 text-label text-ink-secondary">
      <li>{words(`basis_${basis}`)}</li>
      <li>{t(rules.lateCountsAsPresent ? 'lateCounts' : 'lateAbsent')}</li>
      <li>{t(rules.excused === 'left_out' ? 'excusedOut' : 'excusedAbsent')}</li>
      <li>{t('neverCounted')}</li>
      {rules.sample ? <li>{words('sample')}</li> : null}
    </ul>
  );
}

/** One submitted register, as it stands for this student. */
export function AttendanceLine({
  row,
  withDate = true,
}: {
  row: OwnAttendanceRecord;
  withDate?: boolean;
}) {
  const t = useTranslations('Portal.attendance');
  const reports = useTranslations('Teaching.reports');
  const localized = useLocalized();
  const dates = useDates();
  const format = useFormat();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <p className="font-medium">
          {withDate ? `${dates.date(row.date)}, ` : ''}
          {localized(row.subject.name)}
        </p>
        <p className="text-label text-ink-muted">
          {localized(row.period)}, {dates.hours(row.startsAt, row.endsAt)}
          {row.minutesLate ? ` · ${t('late', { count: row.minutesLate })}` : ''}
          {row.leftAt ? ` · ${t('left', { time: dates.clock(row.leftAt) })}` : ''}
          {row.counted ? '' : ` · ${reports('notCounted')}`}
        </p>
      </div>
      <StatusMark status={row.status} />
      <span className="sr-only">
        {format.dateTime(new Date(`${row.date}T12:00:00Z`), 'weekday')}
      </span>
    </div>
  );
}
