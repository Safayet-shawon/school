'use client';

import { CreditCard } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Link } from '@/i18n/navigation';
import { FeeSummary, feesPath } from '@/shared/finance/fee-summary';
import { useFamilyFees } from '@/shared/finance/queries';
import { useMoney } from '@/shared/finance/use-money';
import { PortalCard } from './cards';
import { useWho } from './who';

/**
 * What is billed, paid and due, for the student or for the child the dashboard is about. The API
 * checks the link to that child with every reading, and says who may pay.
 */
export function FeeSlot() {
  const t = useTranslations('Portal.fees');
  const words = useTranslations('Finance.family');
  const money = useMoney();
  const { own, studentId } = useWho();
  const child = own ? undefined : studentId;
  const href = feesPath(child);
  return (
    <PortalCard title={t('title')} href={href} query={useFamilyFees(child)}>
      {(fees) => (
        <div className="grid gap-3 border-t border-line px-4 py-4 md:px-6">
          <FeeSummary fees={fees} narrow />
          {fees.pendingMinor > 0 ? (
            <p className="text-label text-ink-secondary">
              {words('pending', { amount: money(fees.pendingMinor) })}
            </p>
          ) : null}
          {fees.canPay && fees.dueMinor > fees.pendingMinor ? (
            <Button asChild variant="secondary" className="w-full sm:w-fit">
              <Link href={`${href}/pay`}>
                <CreditCard aria-hidden />
                {words('pay')}
              </Link>
            </Button>
          ) : null}
        </div>
      )}
    </PortalCard>
  );
}
