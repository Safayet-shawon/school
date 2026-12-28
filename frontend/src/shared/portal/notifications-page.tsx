'use client';

import { BellOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { PageHeader } from '../records/page-header';
import { NotificationRow, useMarkRead, useNotifications } from '../shell/notification-center';
import { QueryView } from '../shell/query-view';
import { CardSkeleton } from './parts';

type View = 'all' | 'unread';

/** Everything the bell knows, on a page. Each one leads to the record it is about. */
export function NotificationsPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.notifications');
  const query = useNotifications();
  const markRead = useMarkRead();
  const [view, setView] = useState<View>('all');
  const unread = query.data?.filter((item) => !item.read) ?? [];
  return (
    <>
      <PageHeader
        title={shell('nav_own_notifications')}
        description={t('about')}
        action={
          unread.length > 0 ? (
            <Button
              variant="secondary"
              className="max-sm:w-full"
              onClick={() => markRead.mutate(unread.map((item) => item.id))}
            >
              {shell('markAllRead')}
            </Button>
          ) : undefined
        }
      />
      <QueryView query={query} loading={<CardSkeleton />}>
        {(items) => {
          const shown = view === 'all' ? items : unread;
          return (
            <Card className="max-w-3xl overflow-hidden">
              <div className="border-b border-line px-4 py-3 md:px-6">
                <Segmented<View>
                  label={t('show')}
                  value={view}
                  onValueChange={setView}
                  options={[
                    { value: 'all', label: t('all', { count: items.length }) },
                    { value: 'unread', label: t('unread', { count: unread.length }) },
                  ]}
                />
              </div>
              {shown.length === 0 ? (
                <StateMessage
                  icon={BellOff}
                  title={shell('noNotifications')}
                  description={t('noneBody')}
                />
              ) : (
                <ul className="divide-y divide-line">
                  {shown.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      onOpen={() => {
                        if (!item.read) markRead.mutate([item.id]);
                      }}
                    />
                  ))}
                </ul>
              )}
            </Card>
          );
        }}
      </QueryView>
    </>
  );
}
