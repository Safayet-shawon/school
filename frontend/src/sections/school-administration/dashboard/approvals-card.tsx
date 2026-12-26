'use client';

import { InboxIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { ExitList } from '@/design-system/motion/exit-list';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { DecisionButtons, useDecisions } from '../approvals/decision-buttons';
import { firstApprovals } from './first-view';
import { useApprovals } from '../approvals/queries';
import { QueryView } from '@/shared/shell/query-view';

export function ApprovalsCard({ className }: { className?: string }) {
  const t = useTranslations('Approvals');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const query = useApprovals(firstApprovals);
  const { approve, decline, dialog } = useDecisions();
  return (
    <Card aria-labelledby="approvals-title" className={className}>
      <CardHeader
        titleId="approvals-title"
        title={t('cardTitle')}
        action={
          <Button asChild variant="ghost" size="sm" className="-mr-3">
            <Link href="/admin/approvals" aria-label={`${common('viewAll')}: ${t('title')}`}>
              {common('viewAll')}
            </Link>
          </Button>
        }
      />
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(page) =>
          page.items.length === 0 ? (
            <StateMessage
              icon={InboxIcon}
              title={t('emptyPending')}
              description={t('emptyPendingBody')}
            />
          ) : (
            <ExitList
              items={page.items}
              getKey={(approval) => approval.id}
              className="mx-4 divide-y divide-line border-t border-line md:mx-6"
              itemClassName="py-3 max-md:nth-2:border-b-0 max-md:nth-[n+3]:hidden md:py-4"
              render={(approval) => (
                <div className="grid gap-3 md:flex md:items-center md:justify-between md:gap-6">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold">{localized(approval.title)}</span>
                      {approval.dueToday ? <Badge tone="warning">{t('dueToday')}</Badge> : null}
                    </p>
                    <p className="text-label text-ink-secondary">{localized(approval.detail)}</p>
                    <p className="text-caption text-ink-muted">{localized(approval.requestedBy)}</p>
                  </div>
                  <DecisionButtons approval={approval} onApprove={approve} onDecline={decline} />
                </div>
              )}
            />
          )
        }
      </QueryView>
      {dialog}
    </Card>
  );
}
