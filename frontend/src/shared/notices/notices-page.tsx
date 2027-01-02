'use client';

import { BellRing, Megaphone } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormat } from '@/i18n/use-format';
import { useState } from 'react';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Pagination } from '@/design-system/components/pagination';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useCan } from '@/platform/workspace-context';
import { QueryView } from '../shell/query-view';
import { NoticeDialog, PreferencesDialog } from './lazy-notice-dialog';
import { NoticeItem } from './notice-item';
import { useNotices } from './queries';

export function NoticesPage({ startWithForm = false }: { startWithForm?: boolean }) {
  const t = useTranslations('Notices');
  const common = useTranslations('Common');
  const format = useFormat();
  const mayPublish = useCan()('notices.publish');
  const [formOpen, setFormOpen] = useState(startWithForm);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [page, setPage] = useState(1);
  const query = useNotices({ page, pageSize: 5 });
  return (
    <div className="max-w-3xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Text as="h1" variant="title">
            {t('title')}
          </Text>
          <Text tone="secondary">{t('description')}</Text>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full">
          <Button
            variant="secondary"
            onClick={() => setSettingsOpen(true)}
            className="max-sm:w-full"
          >
            <BellRing aria-hidden />
            {t('preferences')}
          </Button>
          {mayPublish ? (
            <Button onClick={() => setFormOpen(true)} className="max-sm:w-full">
              <Megaphone aria-hidden />
              {t('publish')}
            </Button>
          ) : null}
        </div>
      </div>
      <Card aria-label={t('title')}>
        <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <StateMessage icon={Megaphone} title={t('empty')} description={t('emptyBody')} />
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {data.items.map((notice) => (
                    <li key={notice.id} className="px-4 py-5 md:px-6">
                      <NoticeItem notice={notice} heading="h2" />
                    </li>
                  ))}
                </ul>
                <Pagination
                  page={data.pageInfo.page}
                  pageSize={data.pageInfo.pageSize}
                  total={data.pageInfo.total}
                  onPageChange={setPage}
                  summary={(from, to, total) =>
                    common('pageSummary', {
                      from: format.number(from),
                      to: format.number(to),
                      total: format.number(total),
                    })
                  }
                  labels={{
                    nav: common('pagination'),
                    previous: common('previous'),
                    next: common('next'),
                  }}
                  className="border-t border-line px-4 py-3 md:px-6"
                />
              </>
            )
          }
        </QueryView>
      </Card>
      <PreferencesDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      {mayPublish ? <NoticeDialog open={formOpen} onOpenChange={setFormOpen} /> : null}
    </div>
  );
}
