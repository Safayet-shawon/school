'use client';

import { useTranslations } from 'next-intl';
import type { FamilyFees } from '@/api/types';
import { cn } from '@/design-system/lib/cn';
import { Figure } from './parts';
import { useMoney } from './use-money';

/** Where the fee pages of one reader are. A student has one place, a guardian one per child. */
export const feesPath = (studentId?: string) =>
  studentId ? `/guardian/children/${studentId}/fees` : '/student/fees';

/** Billed, paid and due. In a narrow place, such as a card of a dashboard, two stand side by side. */
export function FeeSummary({
  fees,
  narrow,
}: {
  narrow?: boolean;
  fees: Pick<FamilyFees, 'billedMinor' | 'paidMinor' | 'dueMinor' | 'overdueMinor'>;
}) {
  const t = useTranslations('Finance.family');
  const money = useMoney();
  return (
    <div className={cn('grid grid-cols-2 gap-3', !narrow && 'xl:grid-cols-4')}>
      <Figure label={t('due')} value={money(fees.dueMinor)} />
      <Figure
        label={t('overdue')}
        value={money(fees.overdueMinor)}
        tone={fees.overdueMinor > 0 ? 'danger' : undefined}
      />
      <Figure label={t('paid')} value={money(fees.paidMinor)} />
      <Figure label={t('billed')} value={money(fees.billedMinor)} />
    </div>
  );
}
