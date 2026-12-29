'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import type { StaffHistoryLine, StaffRef, StaffShift } from '@/api/types';
import { IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Input } from '@/design-system/components/input';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { MoneyStep } from '@/shared/finance/parts';
import { useMonthName } from '@/shared/finance/use-money';
import { useMoment } from '@/shared/records/use-moment';
import { moveMonth } from './query';

/** One step that is asked once more. A refusal is explained in the words of the staff pages. */
export function StaffStep<T>(props: Omit<ComponentProps<typeof MoneyStep<T>>, 'errors'>) {
  return <MoneyStep {...props} errors="Hr.errors" />;
}

/** Who a record is about: the name, then the ID and the title, always in this order. */
export function PersonLine({ person, href }: { person: StaffRef; href?: string }) {
  const localized = useLocalized();
  const name = localized(person.name);
  return (
    <span className="block min-w-0">
      {href ? (
        <Link
          href={href}
          className="inline-flex min-h-11 items-center font-semibold hover:text-primary hover:underline md:min-h-0"
        >
          {name}
        </Link>
      ) : (
        <span className="block font-semibold">{name}</span>
      )}
      <span className="block text-label wrap-anywhere text-ink-secondary">
        {[person.employeeId, localized(person.title)].filter(Boolean).join(' · ')}
      </span>
    </span>
  );
}

/** "7 h 45 min". Minutes are whole everywhere, so nothing is rounded away here. */
export function useHours() {
  const t = useTranslations('Hr.common');
  return (minutes: number) => {
    const values = { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
    if (values.hours === 0) return t('minutes', values);
    return values.minutes === 0 ? t('hours', values) : t('hoursMinutes', values);
  };
}

/** The time of a moment, and the day after it when a night duty goes past midnight. */
export function useClock() {
  const t = useTranslations('Hr.common');
  const format = useFormat();
  return (moment: string | null, date?: string) => {
    if (!moment) return '—';
    const time = format.dateTime(new Date(moment), 'time');
    return date && moment.slice(0, 10) > date ? t('nextDay', { time }) : time;
  };
}

export function useShiftText() {
  const t = useTranslations('Hr.common');
  const clock = useClock();
  return (shift: StaffShift | null, date?: string) =>
    shift ? `${clock(shift.startsAt)} – ${clock(shift.endsAt, date)}` : t('noDuty');
}

/** Moves a view from month to month. Months that have not begun hold nothing to see. */
export function MonthSteps({
  month,
  latest,
  onChange,
}: {
  month: string;
  latest?: string;
  onChange: (month: string) => void;
}) {
  const t = useTranslations('Hr.common');
  const name = useMonthName();
  return (
    <div className="flex items-center gap-1 max-sm:w-full print:hidden">
      <IconButton label={t('previousMonth')} onClick={() => onChange(moveMonth(month, -1))}>
        <ChevronLeft aria-hidden />
      </IconButton>
      <p aria-live="polite" className="min-w-40 text-center font-semibold max-sm:flex-1">
        {name(month)}
      </p>
      <IconButton
        label={t('nextMonth')}
        disabled={latest !== undefined && month >= latest}
        onClick={() => onChange(moveMonth(month, 1))}
      >
        <ChevronRight aria-hidden />
      </IconButton>
    </div>
  );
}

export function MonthInput(props: Omit<ComponentProps<typeof Input>, 'type'>) {
  return <Input type="month" {...props} />;
}

/** Who did what and when, the newest first. */
export function HistoryList({ lines }: { lines: readonly StaffHistoryLine[] }) {
  const t = useTranslations('Hr.history');
  const localized = useLocalized();
  const moment = useMoment();
  if (lines.length === 0) return <p className="text-label text-ink-secondary">{t('none')}</p>;
  return (
    <ol className="grid gap-3 border-l-2 border-line pl-4">
      {lines.map((line, index) => (
        <li key={`${line.at}-${index}`}>
          <p className="font-semibold">{t(line.action)}</p>
          <p className="text-label text-ink-secondary">
            {t('by', { name: localized(line.by), when: moment(line.at) })}
          </p>
          {line.note ? <p className="text-label wrap-anywhere">{line.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}

export function LoadingCard({ rows = 6 }: { rows?: number }) {
  const common = useTranslations('Common');
  return (
    <Card>
      <SkeletonRows rows={rows} label={common('loading')} />
    </Card>
  );
}

/** A number with its name, small enough to stand in a row of others on a phone. */
export function Count({
  label,
  value,
  href,
  tone,
}: {
  label: string;
  value: ReactNode;
  href?: string;
  tone?: 'danger' | 'warning';
}) {
  const inside = (
    <>
      <span
        className={`block text-title leading-tight font-semibold tabular-nums ${
          tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : ''
        }`}
      >
        {value}
      </span>
      <span className="block text-label text-ink-secondary">{label}</span>
    </>
  );
  const box = 'block rounded-control border border-line bg-surface p-3';
  return href ? (
    <Link href={href} className={`${box} transition-colors hover:border-primary-line`}>
      {inside}
    </Link>
  ) : (
    <div className={box}>{inside}</div>
  );
}
