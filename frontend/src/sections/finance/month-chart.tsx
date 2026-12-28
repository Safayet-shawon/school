'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { FinanceOverview } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { cn } from '@/design-system/lib/cn';
import { useMoney, useMonthName } from '@/shared/finance/use-money';

type Month = FinanceOverview['months'][number];
type Key = 'collectedMinor' | 'incomeMinor' | 'expenseMinor';
const looks: Record<Key, { fill: string; name: 'collected' | 'income' | 'expenses' }> = {
  collectedMinor: { fill: 'bg-data-1', name: 'collected' },
  incomeMinor: { fill: 'bg-data-2', name: 'income' },
  expenseMinor: { fill: 'bg-data-3', name: 'expenses' },
};

/** Collected, income and expenses side by side for each month, on one scale. */
export function MonthChart({ months }: { months: readonly Month[] }) {
  const t = useTranslations('Finance.home');
  const money = useMoney();
  const monthName = useMonthName();
  const [table, setTable] = useState(false);
  // Income of the whole school says nothing about one class, so the API then leaves it out.
  const keys = (Object.keys(looks) as Key[]).filter((key) =>
    months.some((month) => month[key] !== null),
  );
  const used = months.filter((month) => keys.some((key) => month[key]));
  const [chosen, setChosen] = useState<string | null>(null);
  const shown = used.find(({ month }) => month === chosen) ?? used.at(-1);
  const top = Math.max(1, ...used.flatMap((month) => keys.map((key) => month[key] ?? 0)));
  if (!shown) return <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noMonths')}</p>;
  return (
    <div className="px-4 pb-5 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-label">
          {keys.map((key) => (
            <li key={key} className="flex items-center gap-1.5">
              <span className={cn('size-3 rounded-xs', looks[key].fill)} aria-hidden />
              {t(looks[key].name)}
            </li>
          ))}
        </ul>
        <Button size="sm" variant="ghost" aria-pressed={table} onClick={() => setTable(!table)}>
          {t(table ? 'asChart' : 'asTable')}
        </Button>
      </div>
      {table ? (
        <table className="mt-2 w-full text-left text-label">
          <caption className="sr-only">{t('trend')}</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-2 font-semibold">
                {t('month')}
              </th>
              {keys.map((key) => (
                <th key={key} scope="col" className="py-2 pl-2 text-right font-semibold">
                  {t(looks[key].name)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {used.map((month) => (
              <tr key={month.month} className="border-b border-line">
                <th scope="row" className="py-2 pr-2 font-normal">
                  {monthName(month.month, true)}
                </th>
                {keys.map((key) => (
                  <td key={key} className="py-2 pl-2 text-right tabular-nums">
                    {money(month[key] ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <div
            role="group"
            aria-label={t('trend')}
            className="mt-4 flex h-44 gap-1 border-b border-line-strong"
          >
            {used.map((month) => (
              <button
                key={month.month}
                type="button"
                aria-pressed={month.month === shown.month}
                aria-label={[
                  monthName(month.month),
                  ...keys.map((key) => `${t(looks[key].name)} ${money(month[key] ?? 0)}`),
                ].join(', ')}
                onPointerEnter={() => setChosen(month.month)}
                onFocus={() => setChosen(month.month)}
                onClick={() => setChosen(month.month)}
                className={cn(
                  'flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 rounded-t-control px-1',
                  month.month === shown.month && 'bg-sunken',
                )}
              >
                {keys.map((key) => (
                  <span
                    key={key}
                    className={cn('w-full max-w-5 rounded-t-[4px]', looks[key].fill)}
                    style={{ height: `${(Math.max(0, month[key] ?? 0) / top) * 100}%` }}
                  />
                ))}
              </button>
            ))}
          </div>
          <div className="mt-1 flex gap-1 text-center text-caption text-ink-secondary" aria-hidden>
            {used.map(({ month }) => (
              <span key={month} className="min-w-0 flex-1 truncate">
                {monthName(month, true)}
              </span>
            ))}
          </div>
          <p className="mt-3 text-label font-semibold">{monthName(shown.month)}</p>
          <dl className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-label">
            {keys.map((key) => (
              <div key={key} className="flex gap-1.5">
                <dt className="text-ink-secondary">{t(looks[key].name)}</dt>
                <dd className="font-semibold tabular-nums">{money(shown[key] ?? 0)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}
