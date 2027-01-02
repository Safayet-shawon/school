'use client';

import { ClipboardCheck, FileArchive } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PlatformRequestQuery } from '@/api/services/platform';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useUrlList } from '@/shared/records/use-url-list';
import { choicesOf, requestKinds, requestStatuses } from './choices';
import { ListCard } from './parts';
import { useDataRequests, useLifecycleRequests } from './queries';
import { DataRequestEntry, LifecycleEntry } from './requests';
import { requestKeys } from './views';

/** What one operator asked for and another one decides. */
export function ApprovalsPage() {
  const t = useTranslations('Platform.requests');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'lifecycle', label: t('lifecycle'), content: <LifecycleList /> },
          { value: 'data', label: t('data'), content: <DataList /> },
        ]}
      />
    </>
  );
}

function useStatusFilter() {
  const t = useTranslations('Platform');
  return {
    key: 'status',
    label: t('common.status'),
    all: t('common.allStatuses'),
    options: choicesOf(requestStatuses, (value) => t(`requestStatus.${value}`)),
  };
}

function LifecycleList() {
  const t = useTranslations('Platform.requests');
  const list = useUrlList(['status']);
  const query = useLifecycleRequests(list.query as PlatformRequestQuery);
  return (
    <ListCard
      title={t('lifecycle')}
      list={list}
      query={query}
      filters={[useStatusFilter()]}
      empty={{ icon: ClipboardCheck, title: t('none'), body: t('noneBody') }}
      getKey={(row) => row.id}
      entry={(row) => <LifecycleEntry row={row} named />}
    />
  );
}

function DataList() {
  const t = useTranslations('Platform');
  const list = useUrlList(requestKeys);
  const query = useDataRequests(list.query as PlatformRequestQuery);
  const status = useStatusFilter();
  return (
    <ListCard
      title={t('requests.data')}
      list={list}
      query={query}
      filters={[
        status,
        {
          key: 'kind',
          label: t('requests.kind'),
          all: t('requests.allKinds'),
          options: choicesOf(requestKinds, (value) => t(`requestKind.${value}`)),
        },
      ]}
      empty={{ icon: FileArchive, title: t('requests.none'), body: t('requests.noneBody') }}
      getKey={(row) => row.id}
      entry={(row) => <DataRequestEntry row={row} named />}
    />
  );
}
