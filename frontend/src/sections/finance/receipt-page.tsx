'use client';

import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { BackLink } from '@/shared/finance/parts';
import { useReceipt } from '@/shared/finance/queries';
import { ReceiptPaper } from '@/shared/finance/receipt-paper';
import { QueryView } from '@/shared/shell/query-view';

export function ReceiptPage({ receiptId }: { receiptId: string }) {
  const t = useTranslations('Finance.payments');
  const common = useTranslations('Common');
  const query = useReceipt(receiptId);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 print:hidden">
        <BackLink
          href={query.data ? `/finance/payments/${query.data.paymentId}` : '/finance/payments'}
        >
          {t('backToPayment')}
        </BackLink>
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
        {(receipt) => <ReceiptPaper receipt={receipt} />}
      </QueryView>
    </>
  );
}
