'use client';

import { PackageMinus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AssetDisposalQuery } from '@/api/services/assets';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { DisposalEntry } from './disposal-entry';
import { ListCard } from './parts';
import { useDisposals } from './queries';
import { disposalKeys } from './views';

const statuses = ['requested', 'approved', 'rejected', 'cancelled', 'completed'] as const;

export function DisposalsPage() {
  const t = useTranslations('Assets.disposal');
  const common = useTranslations('Assets.common');
  const list = useUrlList(disposalKeys);
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <ListCard
        title={t('title')}
        list={list}
        query={useDisposals(list.query as AssetDisposalQuery)}
        search={t('search')}
        filters={[
          {
            key: 'status',
            label: common('status'),
            all: common('allStatuses'),
            options: statuses.map((value) => ({ value, label: t(`status.${value}`) })),
          },
        ]}
        empty={{ icon: PackageMinus, title: t('none'), body: t('noneBody') }}
        getKey={(row) => row.id}
        entry={(row) => <DisposalEntry row={row} />}
      />
    </>
  );
}
