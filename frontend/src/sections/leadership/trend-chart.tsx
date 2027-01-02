'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { LeadershipTrend } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { cn } from '@/design-system/lib/cn';
import { useDates } from '@/shared/forms/use-dates';
import { useAmount } from './parts';

/**
 * One measure over time, as columns from zero. The same numbers stand in a table behind the
 * button, and that is also what goes on paper and what a screen reader is pointed to.
 */
export function TrendChart({ trend }: { trend: LeadershipTrend }) {
  const t = useTranslations('Leadership');
  const dates = useDates();
  const amount = useAmount();
  const [table, setTable] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const { measure, unit, target, points } = trend;
  const title = t('trend.title', { name: t(`measures.${measure}`) });
  const filled = points.filter((point) => point.value !== null);
  const last = points.findLastIndex((point) => point.value !== null);
  const index = chosen !== null && points[chosen] ? chosen : last;
  const shown = points[index];
  const top =
    unit === 'percent' ? 100 : Math.max(1, ...filled.map((point) => Math.max(0, point.value!)));
  const when = ({ from, to }: { from: string; to: string }) => dates.range(from, to);
  return (
    <Card className="break-inside-avoid">
      <CardHeader
        title={title}
        description={
          target === null ? undefined : t('trend.target', { value: amount(target, unit) })
        }
        action={
          filled.length > 0 ? (
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={table}
              onClick={() => setTable(!table)}
              className="print:hidden"
            >
              {t(table ? 'trend.asChart' : 'trend.asTable')}
            </Button>
          ) : undefined
        }
      />
      {filled.length === 0 || !shown ? (
        <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('trend.none')}</p>
      ) : (
        <div className="px-4 pb-5 md:px-6">
          <div className={table ? 'hidden' : 'print:hidden'}>
            <div
              role="img"
              aria-label={t('trend.summary', {
                name: t(`measures.${measure}`),
                from: dates.date(points[0]!.from),
                to: dates.date(points.at(-1)!.to),
                last: amount(shown.value, unit),
              })}
              onPointerLeave={() => setChosen(null)}
              className="relative flex h-44 gap-px border-b border-line-strong sm:gap-0.5"
            >
              {points.map((point, position) => (
                <span
                  key={point.from}
                  onPointerEnter={() => setChosen(position)}
                  onPointerDown={() => setChosen(position)}
                  className={cn(
                    'flex h-full min-w-0 flex-1 items-end justify-center rounded-t-control',
                    position === index && 'bg-sunken',
                  )}
                >
                  <span
                    className="w-full max-w-6 rounded-t-[4px] bg-data-1"
                    style={{ height: `${(Math.max(0, point.value ?? 0) / top) * 100}%` }}
                  />
                </span>
              ))}
              {target === null ? null : (
                <span
                  className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-ink-muted"
                  style={{ bottom: `${(target / top) * 100}%` }}
                />
              )}
            </div>
            <div className="mt-1 flex justify-between text-caption text-ink-secondary" aria-hidden>
              <span>{dates.date(points[0]!.from)}</span>
              <span>{dates.date(points.at(-1)!.to)}</span>
            </div>
            <p className="mt-3 text-label">
              <span className="text-ink-secondary">{when(shown)}: </span>
              <span className="font-semibold tabular-nums">{amount(shown.value, unit)}</span>
            </p>
          </div>
          <table className={cn('w-full text-left text-label', table ? '' : 'hidden print:table')}>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-2 pr-2 font-semibold">
                  {t('trend.days')}
                </th>
                <th scope="col" className="py-2 pl-2 text-right font-semibold">
                  {t(`measures.${measure}`)}
                </th>
              </tr>
            </thead>
            <tbody>
              {filled.map((point) => (
                <tr key={point.from} className="border-b border-line">
                  <th scope="row" className="py-2 pr-2 font-normal">
                    {when(point)}
                  </th>
                  <td className="py-2 pl-2 text-right tabular-nums">{amount(point.value, unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
