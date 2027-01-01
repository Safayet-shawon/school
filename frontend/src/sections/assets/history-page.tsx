'use client';

import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AssetEventQuery } from '@/api/services/assets';
import type { AssetEventKind } from '@/api/types';
import { useCanAnywhere } from '@/platform/workspace-context';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { ExportButton } from './export-button';
import { EventLine, ListCard } from './parts';
import { useEvents } from './queries';
import { historyKeys } from './views';

const kinds: readonly AssetEventKind[] = [
  'registered',
  'edited',
  'cost_corrected',
  'document_added',
  'assigned',
  'acknowledged',
  'returned',
  'transferred',
  'maintenance_planned',
  'fault_reported',
  'maintenance_started',
  'maintenance_completed',
  'maintenance_cancelled',
  'verified',
  'damaged',
  'missing',
  'recovered',
  'disposal_requested',
  'disposal_approved',
  'disposal_rejected',
  'disposal_cancelled',
  'disposed',
];

export function HistoryPage() {
  const t = useTranslations('Assets');
  const can = useCanAnywhere();
  const list = useUrlList(historyKeys);
  return (
    <>
      <PageHeader
        title={t('history.title')}
        description={t('history.about')}
        action={can('assets.export') ? <ExportButton report="history" query={list.query} /> : null}
      />
      <ListCard
        title={t('history.title')}
        list={list}
        query={useEvents(list.query as AssetEventQuery)}
        search={t('history.search')}
        filters={[
          {
            key: 'kind',
            label: t('history.kind'),
            all: t('history.allKinds'),
            options: kinds.map((value) => ({ value, label: t(`event.${value}`) })),
          },
          { key: 'from', label: t('common.from'), kind: 'day', later: true },
          { key: 'to', label: t('common.to'), kind: 'day', later: true },
        ]}
        empty={{ icon: History, title: t('history.none'), body: t('history.noneBody') }}
        getKey={(row) => row.id}
        whole={(rows) => (
          <div className="pt-4">
            <EventLine events={rows} label={t('history.title')} named />
          </div>
        )}
      />
    </>
  );
}
