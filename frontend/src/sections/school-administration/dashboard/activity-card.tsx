'use client';

import {
  CalendarCheck,
  FileCheck2,
  History,
  Megaphone,
  Settings2,
  UserPlus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ActivityEntry } from '@/api/types';
import { useFormat } from '@/i18n/use-format';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { QueryView } from '@/shared/shell/query-view';
import { useActivity } from './queries';

const icons: Record<ActivityEntry['kind'], LucideIcon> = {
  attendance: CalendarCheck,
  approval: FileCheck2,
  notice: Megaphone,
  admission: UserPlus,
  staff: UsersRound,
  administration: Settings2,
};

export function ActivityCard({ className }: { className?: string }) {
  const t = useTranslations('Dashboard.activity');
  const common = useTranslations('Common');
  const format = useFormat();
  const localized = useLocalized();
  const query = useActivity();
  return (
    <Card aria-labelledby="activity-title" className={className}>
      <CardHeader titleId="activity-title" title={t('title')} />
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(entries) =>
          entries.length === 0 ? (
            <StateMessage icon={History} title={t('empty')} description={t('emptyBody')} />
          ) : (
            <ul className="px-4 pb-3 md:px-6">
              {entries.map((entry) => {
                const Icon = icons[entry.kind];
                return (
                  <li key={entry.id} className="flex gap-3 py-2.5">
                    <Icon
                      className="mt-0.5 size-5 shrink-0 text-ink-muted"
                      strokeWidth={1.75}
                      aria-hidden
                    />
                    <p className="min-w-0 text-label text-pretty">
                      <span className="font-semibold">{localized(entry.actor)}</span>{' '}
                      {localized(entry.summary)}
                      <span className="block text-caption text-ink-muted">
                        {format.dateTime(new Date(entry.at), 'dayMonth')},{' '}
                        {format.dateTime(new Date(entry.at), 'time')}
                      </span>
                    </p>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryView>
    </Card>
  );
}
