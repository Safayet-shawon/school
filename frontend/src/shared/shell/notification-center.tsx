'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Armchair,
  Bell,
  BellOff,
  BriefcaseBusiness,
  CalendarCheck,
  CalendarClock,
  ClipboardList,
  FileCheck,
  Inbox,
  KeyRound,
  LifeBuoy,
  Megaphone,
  Wallet,
  MessageSquareText,
  Package,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormat } from '@/i18n/use-format';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { notificationsService } from '@/api/services/notifications';
import type { AppNotification } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/design-system/components/menu';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { pathForNotification } from '@/platform/navigation/nav-items';
import { useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useOwnWorkspaces } from './workspace-switcher';

const icons: Record<AppNotification['kind'], LucideIcon> = {
  approval: Inbox,
  notice: Megaphone,
  attendance: CalendarCheck,
  access: KeyRound,
  admission: ClipboardList,
  discipline: LifeBuoy,
  timetable: CalendarClock,
  examination: FileCheck,
  finance: Wallet,
  inventory: Package,
  guardian_request: MessageSquareText,
  staff: BriefcaseBusiness,
  asset: Armchair,
};

export function useNotifications() {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.notifications,
    queryFn: ({ signal }) => notificationsService.list(signal),
  });
}

export function useMarkRead() {
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useMutation({
    mutationFn: notificationsService.markRead,
    onMutate: (ids) => {
      client.setQueryData<AppNotification[]>(keys.notifications, (current) =>
        current?.map((item) => (ids.includes(item.id) ? { ...item, read: true } : item)),
      );
    },
    onError: () => client.invalidateQueries({ queryKey: keys.notifications }),
  });
}

export function NotificationCenter() {
  const t = useTranslations('Shell');
  const common = useTranslations('Common');
  const problems = useTranslations('Problems');
  const states = useTranslations('States');
  const [open, setOpen] = useState(false);
  const { data, error, isPending, refetch } = useNotifications();
  const unread = data?.filter((item) => !item.read) ?? [];
  const markRead = useMarkRead();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('notificationsUnread', { count: unread.length })}
          className="relative"
        >
          <Bell aria-hidden />
          {unread.length > 0 ? (
            <span
              aria-hidden
              className="absolute top-1.5 right-1.5 size-2.5 rounded-full border-2 border-surface bg-sun"
            />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t('notifications')}>
        <div className="flex min-h-14 items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5">
          <p className="font-semibold">{t('notifications')}</p>
          {unread.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => markRead.mutate(unread.map((item) => item.id))}
            >
              {t('markAllRead')}
            </Button>
          ) : null}
        </div>
        <div className="overflow-y-auto">
          {isPending ? (
            <SkeletonRows label={common('loading')} />
          ) : error ? (
            <StateMessage
              role="alert"
              tone="danger"
              icon={TriangleAlert}
              title={states('errorTitle')}
              description={problems(toProblem(error).code)}
              action={
                <Button variant="secondary" onClick={() => refetch()}>
                  {common('retry')}
                </Button>
              }
            />
          ) : data.length === 0 ? (
            <StateMessage
              icon={BellOff}
              title={t('noNotifications')}
              description={t('noNotificationsBody')}
            />
          ) : (
            <ul className="divide-y divide-line">
              {data.map((item) => (
                <NotificationRow
                  key={item.id}
                  item={item}
                  onOpen={() => {
                    setOpen(false);
                    if (!item.read) markRead.mutate([item.id]);
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function NotificationRow({ item, onOpen }: { item: AppNotification; onOpen: () => void }) {
  const t = useTranslations('Shell');
  const format = useFormat();
  const localized = useLocalized();
  const { workspace, session } = useWorkspace();
  const own = useOwnWorkspaces();
  const Icon = icons[item.kind];
  return (
    <li>
      <Link
        href={pathForNotification(item, workspace, own, session)}
        onClick={onOpen}
        className="flex gap-3 px-5 py-3.5 transition-colors hover:bg-canvas focus-visible:-outline-offset-2"
      >
        <Icon className="mt-0.5 size-5 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className={item.read ? 'block text-ink-secondary' : 'block font-semibold'}>
            {localized(item.title)}
          </span>
          <span className="text-caption text-ink-muted">
            {format.dateTime(new Date(item.at), 'dayMonth')},{' '}
            {format.dateTime(new Date(item.at), 'time')}
          </span>
        </span>
        {item.read ? null : (
          <span className="mt-2 size-2 shrink-0 rounded-full bg-sun">
            <span className="sr-only">{t('unread')}</span>
          </span>
        )}
      </Link>
    </li>
  );
}
