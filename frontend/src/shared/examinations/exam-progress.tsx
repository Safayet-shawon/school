'use client';

import { useTranslations } from 'next-intl';
import type { ExamSummary, RegisterCounts } from '@/api/types';
import { useFormat } from '@/i18n/use-format';

const parts = [
  ['approved', 'bg-success'],
  ['verified', 'bg-primary'],
  ['submitted', 'bg-warning'],
  ['draft', 'bg-primary-line'],
] as const;

/** How far the registers of an examination are. The words say what the bar only suggests. */
export function MarksProgress({ exam }: { exam: Pick<ExamSummary, 'registers'> }) {
  const t = useTranslations('Examinations.home');
  const format = useFormat();
  const { registers } = exam;
  const of = (key: Exclude<keyof RegisterCounts, 'total'>) =>
    key === 'approved' ? registers.approved + registers.published : registers[key];
  if (registers.total === 0)
    return <p className="text-label text-ink-secondary">{t('noRegisters')}</p>;
  return (
    <div>
      <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-sunken">
        {parts.map(([key, tone]) => (
          <span
            key={key}
            className={tone}
            style={{ width: `${(of(key) / registers.total) * 100}%` }}
          />
        ))}
      </div>
      <p className="mt-1.5 text-label text-ink-secondary">
        {t('progress', {
          approved: format.number(of('approved')),
          total: format.number(registers.total),
          waiting: format.number(registers.submitted + registers.verified),
          open: format.number(registers.notStarted + registers.draft),
        })}
      </p>
    </div>
  );
}
