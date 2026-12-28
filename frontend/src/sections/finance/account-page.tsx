'use client';

import { BadgePercent, FilePlus2, HandCoins } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan } from '@/platform/workspace-context';
import { FeeSummary } from '@/shared/finance/family-fees';
import { FeeInvoices, FeeReceipts } from '@/shared/finance/fee-invoices';
import { BackLink } from '@/shared/finance/parts';
import { useFeeAccount } from '@/shared/finance/queries';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { ConcessionButton } from './concession-form';

/** Everything about the fees of one student, as the office sees it. */
export function AccountPage({ studentId }: { studentId: string }) {
  const t = useTranslations('Finance.account');
  const family = useTranslations('Finance.family');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const can = useCan();
  const query = useFeeAccount(studentId);
  return (
    <>
      <BackLink href="/finance/dues">{t('back')}</BackLink>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(fees) => (
          <>
            <PageHeader
              title={localized(fees.student.name)}
              description={[
                fees.student.institutionalId,
                fees.student.placement ? localized(fees.student.placement.section.name) : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              action={
                <>
                  {can('finance.adjust') ? (
                    <ConcessionButton studentId={studentId}>
                      <BadgePercent aria-hidden />
                      {t('yearDiscount')}
                    </ConcessionButton>
                  ) : null}
                  {can('finance.bill') ? (
                    <Button asChild size="lg" variant="secondary">
                      <Link href={`/finance/invoices/new?studentId=${studentId}`}>
                        <FilePlus2 aria-hidden />
                        {t('newInvoice')}
                      </Link>
                    </Button>
                  ) : null}
                  {can('finance.collect') && fees.dueMinor > fees.pendingMinor ? (
                    <Button asChild size="lg">
                      <Link href={`/finance/collect?studentId=${studentId}`}>
                        <HandCoins aria-hidden />
                        {t('collect')}
                      </Link>
                    </Button>
                  ) : null}
                </>
              }
            />
            <div className="grid gap-4">
              <FeeSummary fees={fees} />
              <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                  <CardHeader title={family('invoices')} />
                  <FeeInvoices invoices={fees.invoices} />
                </Card>
                <Card>
                  <CardHeader title={family('receipts')} />
                  <FeeReceipts receipts={fees.receipts} base="/finance/receipts" />
                </Card>
              </div>
            </div>
          </>
        )}
      </QueryView>
    </>
  );
}
