'use client';

import { MessagesSquare, PencilLine } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { CommunicationQuery } from '@/api/services/communications';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { noticeKeys } from '../views';
import { HubTabs, StageBadge, useAddressee, useHubPath } from './parts';
import { useNoticeList } from './queries';

const stages = ['draft', 'in_review', 'scheduled', 'published', 'archived'] as const;
const audiences = ['everyone', 'students', 'guardians', 'staff'] as const;

/** Notices from the first draft to the archive. */
export function HubPage() {
  const t = useTranslations('Leadership.hub');
  const notices = useTranslations('Notices');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const addressee = useAddressee();
  const path = useHubPath();
  const list = useUrlList(noticeKeys);
  const query = useNoticeList(list.query as CommunicationQuery);
  const write = (
    <Button asChild className="max-sm:w-full">
      <Link href={path('/new')}>
        <PencilLine aria-hidden />
        {t('write')}
      </Link>
    </Button>
  );
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} action={write} />
      <HubTabs current="notices" />
      <Card aria-label={t('tab_notices')}>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            {
              key: 'stage',
              label: t('stage'),
              all: t('allStages'),
              options: stages.map((value) => ({ value, label: t(`stage_${value}`) })),
            },
            {
              key: 'audience',
              label: t('audience'),
              all: t('allAudiences'),
              options: audiences.map((value) => ({
                value,
                label: notices(`audience_${value}`),
              })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
          {({ items, pageInfo }) =>
            items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={MessagesSquare}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <ul aria-label={t('tab_notices')} className="divide-y divide-line">
                  {items.map((notice) => (
                    <li key={notice.id} className="px-4 py-4 md:px-6">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Link
                          href={path(`/${notice.id}`)}
                          className="inline-flex min-h-11 items-center font-semibold wrap-anywhere hover:text-primary hover:underline md:min-h-0"
                        >
                          {localized(notice.title).trim() || t('untitled')}
                        </Link>
                        <StageBadge stage={notice.stage} />
                      </div>
                      <p className="text-label text-ink-secondary">
                        {addressee(notice)} · {t('reach', { count: notice.reach.people })}
                      </p>
                      <p className="text-label text-ink-secondary">
                        {t('byOn', {
                          name: localized(notice.author),
                          date: dates.date(notice.publishOn),
                        })}
                      </p>
                      {notice.deliveries.failed > 0 ? (
                        <p className="mt-1 text-label font-medium text-danger">
                          {t('someFailed', { count: notice.deliveries.failed })}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <ListPagination pageInfo={pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
