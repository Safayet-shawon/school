'use client';

import { useTranslations } from 'next-intl';
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/design-system/lib/cn';
import { useMonthName } from '@/shared/finance/use-money';

interface Series {
  name: string;
  values: readonly number[];
  /** A full class name, because Tailwind reads the source. */
  fill: 'bg-data-1' | 'bg-data-2';
}

/** Two, two and a half, five or ten times a power of ten, so the lines stand at round numbers. */
export function roundTop(most: number) {
  if (most <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(most));
  return [1, 2, 2.5, 5, 10].map((step) => step * power).find((step) => step >= most)!;
}

/**
 * One bar for each month, or two beside each other on the same scale. The month that is pointed at,
 * or chosen with the arrow keys, is written out above. The table below says all of it in words.
 */
export function MonthChart({
  label,
  months,
  series,
  write,
  short = write,
}: {
  label: string;
  months: readonly string[];
  series: readonly Series[];
  write: (value: number) => string;
  /** For the scale, where there is little room. */
  short?: (value: number) => string;
}) {
  const t = useTranslations('Platform.overview');
  const monthName = useMonthName();
  const last = months.length - 1;
  const [active, setActive] = useState<number | null>(null);
  const shown = Math.min(active ?? last, last);
  const top = roundTop(Math.max(...series.flatMap((item) => item.values), 0));
  const said = series.map((item) => `${item.name} ${write(item.values[shown] ?? 0)}`).join(', ');

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = Math.floor(((event.clientX - box.left) / box.width) * months.length);
    setActive(Math.min(last, Math.max(0, at)));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const next = { ArrowLeft: shown - 1, ArrowRight: shown + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(0, next)));
  };

  return (
    <div className="relative px-4 pb-5 md:px-6 large-text:px-2">
      <p className="text-label text-ink-secondary">{monthName(months[shown]!)}</p>
      <ul className="mb-4 flex flex-wrap gap-x-6 gap-y-1">
        {series.map((item) => (
          <li key={item.name} className="flex flex-wrap items-baseline gap-x-2">
            {series.length > 1 ? (
              <span className={cn('size-2.5 shrink-0 rounded-xs', item.fill)} aria-hidden />
            ) : null}
            <span className="text-title font-semibold tabular-nums">
              {write(item.values[shown] ?? 0)}
            </span>
            <span className="text-label text-ink-secondary">{item.name}</span>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div
          className="relative h-40 min-w-10 text-right text-caption text-ink-muted tabular-nums"
          aria-hidden
        >
          {/* Keeps the column as wide as its longest number. */}
          <span className="invisible">{short(top)}</span>
          {[0, 0.5, 1].map((share) => (
            <span
              key={share}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${(1 - share) * 100}%` }}
            >
              {short(top * share)}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={shown}
          aria-valuetext={`${monthName(months[shown]!)}: ${said}`}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
          className="relative flex h-40 touch-pan-y items-stretch rounded-xs outline-offset-4"
        >
          {[0, 50, 100].map((at) => (
            <span
              key={at}
              aria-hidden
              className="absolute inset-x-0 h-px bg-line"
              style={{ top: `${at}%` }}
            />
          ))}
          {months.map((month, index) => (
            <span
              key={month}
              aria-hidden
              className={cn(
                'relative flex min-w-0 flex-1 items-end justify-center gap-0.5 px-0.5 sm:px-1.5',
                active !== null && index === shown && 'bg-sunken',
              )}
            >
              {series.map((item) => (
                <span
                  key={item.name}
                  className={cn('max-w-9 flex-1 rounded-t-xs', item.fill)}
                  style={{ height: `${((item.values[index] ?? 0) / top) * 100}%` }}
                />
              ))}
            </span>
          ))}
        </div>
        <div className="col-start-2 mt-2 flex text-caption text-ink-muted" aria-hidden>
          {months.map((month, index) => (
            <span
              key={month}
              className={cn(
                'min-w-0 flex-1 text-center',
                months.length > 6 && (last - index) % 2 === 1 && 'max-sm:invisible',
              )}
            >
              {monthName(month, true)}
            </span>
          ))}
        </div>
      </div>
      {/* A table is never narrower than its words, so what hides it is a box around it. */}
      <div className="sr-only w-full!">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">{t('month')}</th>
              {series.map((item) => (
                <th key={item.name} scope="col">
                  {item.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((month, index) => (
              <tr key={month}>
                <th scope="row">{monthName(month)}</th>
                {series.map((item) => (
                  <td key={item.name}>{write(item.values[index] ?? 0)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
