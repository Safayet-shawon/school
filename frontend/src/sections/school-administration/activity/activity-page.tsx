'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { auditService, type AuditQuery } from '@/api/services/administration';
import type { AuditResource } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { DateInput } from '@/design-system/components/input';
import { useRouter } from '@/i18n/navigation';
import { useQueryKeys } from '@/platform/workspace-context';
import { firstPage } from '../kit/first-view';
import { ListPanel, useList } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { auditActions, HistoryDays } from './history-days';

const resources: readonly AuditResource[] = [
  'institution',
  'campus',
  'academic_year',
  'academic_session',
  'term',
  'shift',
  'class',
  'group',
  'section',
  'subject',
  'subject_mapping',
  'room',
  'calendar_event',
  'policy',
  'member',
  'role',
  'assignment',
  'import',
  'approval',
  'notice',
  'cover',
  'admission_cycle',
  'application',
  'enrollment_rules',
  'student',
  'enrollment',
  'guardian_link',
  'student_document',
  'promotion',
];

export function ActivityPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.activity');
  const record = useSearchParams().get('record') ?? undefined;
  return (
    <>
      <PageHeader title={nav('nav_activity')} description={t('description')} />
      {/* Another record is another list, so its filters start again. */}
      <Records key={record ?? 'all'} record={record} />
    </>
  );
}

function Records({ record }: { record: string | undefined }) {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.activity');
  const names = useTranslations('Admin.resources');
  const router = useRouter();
  const keys = useQueryKeys();
  const list = useList();
  const request = firstPage({ ...list.query, resourceId: record }) as AuditQuery;
  const query = useQuery({
    queryKey: keys.admin.audit(request),
    queryFn: ({ signal }) => auditService.list(request, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <ListPanel
      title={nav('nav_activity')}
      heading={
        record ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-primary-soft px-4 py-2.5 md:px-6">
            <p className="font-medium">{t('one')}</p>
            <Button variant="secondary" size="sm" onClick={() => router.push('/admin/activity')}>
              {t('showAll')}
            </Button>
          </div>
        ) : null
      }
      icon={History}
      empty={t('empty')}
      searchLabel={t('search')}
      list={list}
      query={query}
      filters={[
        {
          key: 'action',
          label: t('action'),
          all: t('allActions'),
          options: auditActions.map((value) => ({ value, label: t(`act_${value}`) })),
        },
        ...(record
          ? []
          : [
              {
                key: 'resource',
                label: t('resource'),
                all: t('allRecords'),
                options: resources.map((value) => ({ value, label: names(value) })),
              },
            ]),
      ]}
      action={
        <div className="grid gap-2.5 max-sm:w-full sm:flex">
          {(['from', 'to'] as const).map((key) => (
            <label
              key={key}
              className="grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-2 text-label sm:flex"
            >
              <span className="text-ink-secondary">{t(key)}</span>
              <DateInput
                className="min-w-0"
                value={list.values[key] ?? ''}
                onChange={(event) => list.setValue(key, event.target.value || undefined)}
              />
            </label>
          ))}
        </div>
      }
    >
      {(items) => <HistoryDays items={items} />}
    </ListPanel>
  );
}
