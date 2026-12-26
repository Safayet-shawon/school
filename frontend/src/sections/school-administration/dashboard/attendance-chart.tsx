'use client';

import { useTranslations } from 'next-intl';
import { useFormat } from '@/i18n/use-format';
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { AttendanceReport } from '@/api/types';
import { cn } from '@/design-system/lib/cn';

const STEP = 0.05;

export function chartScale(rates: readonly number[], target: number) {
  const min = Math.floor((Math.min(...rates, target) - 0.005) / STEP) * STEP;
  const max = Math.min(1, Math.ceil((Math.max(...rates, target) + 0.005) / STEP) * STEP);
  const ticks: number[] = [];
  for (let tick = min; tick <= max + 1e-9; tick += STEP) ticks.push(Math.round(tick * 100) / 100);
  return { ticks, y: (rate: number) => ((max - rate) / (max - min)) * 100 };
}

/**
 * Drawn on a stretched 100 by 100 grid with HTML labels on top, so it is right
 * at any width without measuring the page.
 */
export function AttendanceChart({ report }: { report: AttendanceReport }) {
  const t = useTranslations('Dashboard.attendance');
  const format = useFormat();
  const days = report.days.map((day) => ({ ...day, rate: day.present / day.enrolled }));
  const last = days.length - 1;
  const [active, setActive] = useState<number | null>(null);
  const shown = Math.min(active ?? last, last);
  const day = days[shown]!;

  const { ticks, y } = chartScale(
    days.map((item) => item.rate),
    report.target,
  );
  const x = (index: number) => (index / last) * 100;
  const points = days.map((item, index) => `${x(index)},${y(item.rate)}`).join(' ');
  /** First, last and every third day back from today: never close enough to collide. */
  const labelled = days
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => index === 0 || (index > 2 && (last - index) % 3 === 0));
  const percent = (value: number) => format.number(value, 'percent');
  const dateOf = (value: string) => new Date(`${value}T12:00:00+06:00`);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setActive(Math.round(Math.min(1, Math.max(0, ratio)) * last));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const next = { ArrowLeft: shown - 1, ArrowRight: shown + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(0, next)));
  };

  const detail = t('pointDetail', {
    present: format.number(day.present),
    enrolled: format.number(day.enrolled),
  });

  return (
    <div className="px-4 md:px-6">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-figure font-semibold tracking-[-0.015em] bn:tracking-normal">
          {percent(day.rate)}
        </span>
        <span className="text-label text-ink-secondary">
          {format.dateTime(dateOf(day.date), 'weekday')}
          <span aria-hidden className="mx-1.5">
            ·
          </span>
          {detail}
        </span>
      </p>

      <div className="mt-4 grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2 pr-2">
        <div className="relative h-40 sm:h-52" aria-hidden>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2 text-caption text-ink-muted tabular-nums"
              style={{ top: `${y(tick)}%` }}
            >
              {format.number(tick, { style: 'percent' })}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={t('chartLabel')}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={shown}
          aria-valuetext={`${format.dateTime(dateOf(day.date), 'weekday')}: ${percent(day.rate)}, ${detail}`}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerMove}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
          className="relative h-40 touch-pan-y rounded-xs outline-offset-8 sm:h-52"
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden
          >
            {ticks.map((tick) => (
              <line
                key={tick}
                x1="0"
                x2="100"
                y1={y(tick)}
                y2={y(tick)}
                className="stroke-line"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <line
              x1="0"
              x2="100"
              y1={y(report.target)}
              y2={y(report.target)}
              className="stroke-ink-secondary"
              strokeWidth="1.5"
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              points={points}
              fill="none"
              className="stroke-primary"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            aria-hidden
            className="absolute left-0 rounded-xs bg-surface/85 px-1 text-caption text-ink-secondary"
            style={{ top: `calc(${y(report.target)}% + 3px)` }}
          >
            {t('target', { rate: format.number(report.target, { style: 'percent' }) })}
          </span>
          {active !== null ? (
            <span
              aria-hidden
              className="absolute inset-y-0 w-px -translate-x-1/2 bg-ink-muted"
              style={{ left: `${x(shown)}%` }}
            />
          ) : null}
          <span
            aria-hidden
            className="absolute size-3.5 -translate-1/2 rounded-full border-2 border-surface bg-primary"
            style={{ left: `${x(shown)}%`, top: `${y(day.rate)}%` }}
          />
        </div>
        <div className="relative col-start-2 mt-2 h-6" aria-hidden>
          {labelled.map(({ item, index }) => (
            <span
              key={item.date}
              className={cn(
                'absolute -translate-x-1/2 text-caption whitespace-nowrap text-ink-muted first:translate-x-0 last:-translate-x-full',
                last - index === 3 && 'max-sm:hidden',
              )}
              style={{ left: `${x(index)}%` }}
            >
              {format.dateTime(dateOf(item.date), 'dayMonth')}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
