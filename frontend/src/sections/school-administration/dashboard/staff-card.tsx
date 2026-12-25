'use client';

import { useTranslations } from 'next-intl';
import type { Headcount } from '@/api/types';
import { useFormat } from '@/i18n/use-format';
import { Card, CardHeader } from '@/design-system/components/card';
import { Skeleton } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { QueryView } from '@/shared/shell/query-view';
import { useSummary } from './queries';

const states = [
  { key: 'present', color: 'bg-data-1' },
  { key: 'late', color: 'bg-data-2' },
  { key: 'onLeave', color: 'bg-data-3' },
  { key: 'absent', color: 'bg-data-4' },
] as const;

export function StaffCard({ className }: { className?: string }) {
  const t = useTranslations('Dashboard.staffCard');
  const common = useTranslations('Common');
  const query = useSummary();
  return (
    <Card aria-labelledby="staff-title" className={className}>
      <CardHeader titleId="staff-title" title={t('title')} />
      <QueryView
        query={query}
        loading={
          <div
            role="status"
            aria-label={common('loading')}
            className="grid gap-8 px-4 pb-6 md:px-6"
          >
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        }
      >
        {({ staff }) => (
          <div className="grid gap-5 px-4 pb-5 md:px-6">
            <StaffGroup name={t('teaching')} group={staff.teaching} />
            <StaffGroup name={t('support')} group={staff.support} />
          </div>
        )}
      </QueryView>
    </Card>
  );
}

function StaffGroup({ name, group }: { name: string; group: Headcount }) {
  const t = useTranslations('Dashboard.staffCard');
  const format = useFormat();
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-medium">{name}</span>
        <span className="text-label text-ink-secondary">
          {t('of', {
            present: format.number(group.present + group.late),
            total: format.number(group.total),
          })}
        </span>
      </p>
      <div aria-hidden className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {states.map(({ key, color }) =>
          group[key] > 0 ? (
            <span
              key={key}
              className={cn('min-w-1.5 basis-0', color)}
              style={{ flexGrow: group[key] }}
            />
          ) : null,
        )}
      </div>
      <dl className="mt-2.5 grid grid-cols-2 gap-x-6 gap-y-1">
        {states.map(({ key, color }) => (
          <div key={key} className="flex items-center gap-2 text-label">
            <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', color)} />
            <dt className="text-ink-secondary">{t(key)}</dt>
            <dd className="ml-auto font-semibold tabular-nums">{format.number(group[key])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
