'use client';

import { BarChart3, Building2, ChevronRight, CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { InventoryApproval } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useMoney } from '@/shared/finance/use-money';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from './parts';
import { useApprovalPath, usePaths } from './paths';
import { useInventoryApprovals } from './queries';

/** Everything of the stores, the purchases and the shop that waits for one decision. */
export function ApprovalsPage() {
  const t = useTranslations('Inventory.approvals');
  const path = usePaths();
  const query = useInventoryApprovals();
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          <>
            <Button asChild variant="secondary">
              <Link href={path('suppliers') ?? '#'}>
                <Building2 aria-hidden />
                {t('suppliers')}
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href={path('reports') ?? '#'}>
                <BarChart3 aria-hidden />
                {t('reports')}
              </Link>
            </Button>
          </>
        }
      />
      <QueryView query={query} loading={<LoadingCard />}>
        {({ items }) => (
          <Card>
            {items.length === 0 ? (
              <StateMessage icon={CircleCheck} title={t('none')} description={t('noneBody')} />
            ) : (
              <ul className="divide-y divide-line">
                {items.map((row) => (
                  <li key={`${row.kind}-${row.id}`}>
                    <Waiting row={row} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </QueryView>
    </>
  );
}

function Waiting({ row }: { row: InventoryApproval }) {
  const t = useTranslations('Inventory.approvals');
  const localized = useLocalized();
  const moment = useMoment();
  const money = useMoney();
  const href = useApprovalPath()(row) ?? '#';
  return (
    <Link
      href={href}
      className="flex min-h-16 items-center gap-4 px-4 py-3.5 transition-colors hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
    >
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge>{t(`kinds.${row.kind}`)}</Badge>
          <span className="font-semibold">{row.number}</span>
        </span>
        <span className="mt-1 block wrap-anywhere">{localized(row.title)}</span>
        <span className="block text-label text-ink-secondary">
          {localized(row.by)} · {moment(row.at)}
          {row.own ? ` · ${t('own')}` : ''}
        </span>
      </span>
      {row.amountMinor === null ? null : (
        <span className="text-right font-semibold tabular-nums">{money(row.amountMinor)}</span>
      )}
      <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
    </Link>
  );
}
