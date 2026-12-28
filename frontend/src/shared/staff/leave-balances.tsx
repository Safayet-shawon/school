'use client';

import { useTranslations } from 'next-intl';
import type { LeaveBalance } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';

/** What is left of each kind of leave this year, as a number and as a bar. */
export function LeaveBalances({ balances }: { balances: readonly LeaveBalance[] }) {
  const t = useTranslations('Hr.leave');
  const localized = useLocalized();
  const format = useFormat();
  if (balances.length === 0) return <p className="text-ink-secondary">{t('noTypes')}</p>;
  return (
    <ul className="grid gap-3.5">
      {balances.map(({ type, paid, yearlyDays, takenDays, pendingDays, remainingDays }) => (
        <li key={type.id}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="font-semibold">{localized(type.name)}</span>
            <span className="text-label tabular-nums">
              {yearlyDays === null
                ? t('taken', { days: format.number(takenDays) })
                : t('leftOf', {
                    days: format.number(remainingDays ?? 0),
                    total: format.number(yearlyDays),
                  })}
            </span>
          </div>
          {yearlyDays ? (
            <div aria-hidden className="my-1 flex h-2 overflow-hidden rounded-full bg-sunken">
              <span
                className="bg-primary"
                style={{ width: `${(takenDays / yearlyDays) * 100}%` }}
              />
              <span
                className="bg-warning"
                style={{ width: `${(pendingDays / yearlyDays) * 100}%` }}
              />
            </div>
          ) : null}
          <span className="text-caption text-ink-secondary">
            {[
              t(paid ? 'paid' : 'unpaid'),
              pendingDays > 0 ? t('waiting', { count: pendingDays }) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </li>
      ))}
    </ul>
  );
}
