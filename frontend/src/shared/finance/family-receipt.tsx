'use client';

import { SearchX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { QueryView } from '@/shared/shell/query-view';
import { feesPath } from './family-fees';
import { BackLink } from './parts';
import { useFamilyFees } from './queries';
import { ReceiptPaper } from './receipt-paper';

/** One receipt out of the family's own list, so it can never show somebody else's. */
export function FamilyReceiptPage({
  receiptId,
  studentId,
}: {
  receiptId: string;
  studentId?: string;
}) {
  const t = useTranslations('Finance.family');
  const states = useTranslations('States');
  const common = useTranslations('Common');
  const query = useFamilyFees(studentId);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 print:hidden">
        <BackLink href={feesPath(studentId)}>{t('backToFees')}</BackLink>
        <PrintButton />
      </div>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {({ receipts }) => {
          const receipt = receipts.find((row) => row.id === receiptId);
          return receipt ? (
            <ReceiptPaper receipt={receipt} />
          ) : (
            <StateMessage
              heading
              icon={SearchX}
              title={states('goneTitle')}
              description={states('goneBody')}
            />
          );
        }}
      </QueryView>
    </>
  );
}
