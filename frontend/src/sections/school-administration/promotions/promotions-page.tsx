'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, TrendingUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { promotionsService, type PromotionQuery } from '@/api/services/students';
import type { PromotionSummary } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { DataTable } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useQueryKeys } from '@/platform/workspace-context';
import { promotionKeys } from '../kit/first-view';
import { ListPanel } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { StatusBadge } from '../kit/status-badge';
import { useMoment } from '../kit/use-moment';
import { useUrlList } from '../kit/use-url-list';
import { useCountWords } from './use-count-words';

/** Drafts that are being prepared, and every promotion of the past. */
export function PromotionsPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Students.promotion');
  const words = useTranslations('Admin.common');
  const states = useTranslations('Admin.status');
  const keys = useQueryKeys();
  const list = useUrlList(promotionKeys);
  const request = list.query as unknown as PromotionQuery;
  const query = useQuery({
    queryKey: keys.admin.promotions(request),
    queryFn: ({ signal }) => promotionsService.list(request, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader
        title={nav('nav_promotions')}
        description={t('description')}
        action={
          <Button asChild>
            <Link href="/admin/promotions/new">
              <Plus aria-hidden />
              {t('new')}
            </Link>
          </Button>
        }
      />
      <ListPanel
        title={nav('nav_promotions')}
        icon={TrendingUp}
        empty={t('empty')}
        emptyBody={t('emptyBody')}
        list={list}
        query={query}
        filters={[
          {
            key: 'status',
            label: words('status'),
            all: t('anyStatus'),
            options: (['draft', 'confirmed', 'cancelled'] as const).map((value) => ({
              value,
              label: states(value),
            })),
          },
        ]}
      >
        {(rows) => <Table rows={rows} />}
      </ListPanel>
    </>
  );
}

function Table({ rows }: { rows: readonly PromotionSummary[] }) {
  const nav = useTranslations('Shell');
  const t = useTranslations('Students.promotion');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const moment = useMoment();
  const counted = useCountWords();
  return (
    <DataTable
      caption={nav('nav_promotions')}
      rows={rows}
      getKey={(row) => row.id}
      columns={[
        {
          key: 'years',
          header: t('years'),
          role: 'lead',
          cell: (row) => (
            <Link
              href={`/admin/promotions/${row.id}`}
              className="font-semibold hover:text-primary hover:underline"
            >
              {t('yearsNamed', {
                from: localized(row.fromYear.name),
                to: localized(row.toYear.name),
              })}
            </Link>
          ),
        },
        { key: 'students', header: t('students'), cell: (row) => counted(row.counts) },
        {
          key: 'prepared',
          header: t('prepared'),
          cell: (row) =>
            t('whoWhen', { name: localized(row.createdBy), when: moment(row.createdAt) }),
        },
        {
          key: 'closed',
          header: t('closed'),
          cell: (row) =>
            row.closedBy && row.closedAt
              ? t('whoWhen', { name: localized(row.closedBy), when: moment(row.closedAt) })
              : '–',
        },
        {
          key: 'status',
          header: words('status'),
          cell: (row) => <StatusBadge status={row.status} />,
        },
      ]}
    />
  );
}
