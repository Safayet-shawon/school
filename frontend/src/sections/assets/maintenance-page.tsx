'use client';

import { Armchair, Wrench } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AssetMaintenanceQuery } from '@/api/services/assets';
import { Button } from '@/design-system/components/button';
import { Link } from '@/i18n/navigation';
import { useCanAnywhere } from '@/platform/workspace-context';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { ListCard, useAssetPath } from './parts';
import { useWork } from './queries';
import { workKeys } from './views';
import { WorkEntry } from './work-entry';

const statuses = [
  'open',
  'scheduled',
  'reported',
  'in_progress',
  'completed',
  'cancelled',
] as const;

export function MaintenancePage() {
  const t = useTranslations('Assets.work');
  const common = useTranslations('Assets.common');
  const path = useAssetPath();
  const can = useCanAnywhere();
  const list = useUrlList(workKeys);
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          can('assets.maintain') ? (
            <Button asChild>
              <Link href={path('/register')}>
                <Armchair aria-hidden />
                {t('choose')}
              </Link>
            </Button>
          ) : null
        }
      />
      <ListCard
        title={t('title')}
        list={list}
        query={useWork(list.query as AssetMaintenanceQuery)}
        search={t('search')}
        filters={[
          {
            key: 'status',
            label: common('status'),
            all: common('allStatuses'),
            options: statuses.map((value) => ({ value, label: t(`status.${value}`) })),
          },
          {
            key: 'kind',
            label: t('kind'),
            all: t('allKinds'),
            options: (['preventive', 'repair', 'inspection'] as const).map((value) => ({
              value,
              label: t(`kinds.${value}`),
            })),
          },
        ]}
        empty={{ icon: Wrench, title: t('none'), body: t('noneBody') }}
        getKey={(row) => row.id}
        entry={(job) => <WorkEntry job={job} />}
      />
    </>
  );
}
