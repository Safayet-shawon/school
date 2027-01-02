'use client';

import { Download, Megaphone } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/design-system/components/button';
import { Skeleton } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useFormat } from '@/i18n/use-format';
import { can as holds } from '@/platform/access/permissions';
import { useCan, useWorkspace } from '@/platform/workspace-context';
import { NoticeDialog } from '@/shared/notices/lazy-notice-dialog';
import { NoticesCard } from '@/shared/notices/notices-card';
import { useSchoolDay } from '@/shared/school-day';
import { ActivityCard } from './activity-card';
import { ApprovalsCard } from './approvals-card';
import { AttendanceCard } from './attendance-card';
import { SchoolDayPanel } from './school-day-panel';
import { StaffCard } from './staff-card';
import { SummaryStrip } from './summary-strip';
import { useAttendanceDownload } from './use-attendance-download';

export function DashboardPage() {
  const t = useTranslations('Dashboard');
  const format = useFormat();
  const can = useCan();
  const { session } = useWorkspace();
  const { data: day, error } = useSchoolDay();
  return (
    <div className="grid gap-4 md:gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-sm:flex-1 max-sm:basis-36">
          <Text as="h1" variant="title">
            {t('title')}
          </Text>
          {day ? (
            <Text tone="secondary">{format.dateTime(new Date(day.now), 'fullDate')}</Text>
          ) : error ? null : (
            <Skeleton className="my-1 h-4 w-52 max-w-full" />
          )}
        </div>
        <QuickActions />
      </div>
      <SchoolDayPanel />
      <SummaryStrip />
      <div className="grid grid-cols-1 items-start gap-4 md:gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-1 gap-4 md:gap-5">
          {holds(session, 'attendance.view') ? <AttendanceCard /> : null}
          {can('approvals.view') ? <ApprovalsCard className="max-md:order-first" /> : null}
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-4 md:gap-5 md:max-xl:grid-cols-2 md:max-xl:items-start">
          {can('notices.view') ? <NoticesCard className="md:max-xl:col-span-2" /> : null}
          <StaffCard />
          <ActivityCard />
        </div>
      </div>
    </div>
  );
}

function QuickActions() {
  const t = useTranslations('Dashboard.actions');
  const can = useCan();
  const download = useAttendanceDownload();
  const [noticeOpen, setNoticeOpen] = useState(false);
  const mayExport = can('attendance.export');
  const mayPublish = can('notices.publish');
  if (!mayExport && !mayPublish) return null;
  return (
    <div
      role="group"
      aria-label={t('title')}
      className="flex shrink-0 gap-2 sm:max-w-full sm:flex-wrap"
    >
      {mayExport ? (
        <Button
          variant="secondary"
          loading={download.isPending}
          onClick={() => download.mutate('all')}
          className="max-sm:hidden"
        >
          <Download aria-hidden />
          {t('download')}
        </Button>
      ) : null}
      {mayPublish ? (
        <>
          <Button aria-label={t('notice')} onClick={() => setNoticeOpen(true)}>
            <Megaphone aria-hidden />
            <span className="sm:hidden">{t('noticeShort')}</span>
            <span className="max-sm:hidden">{t('notice')}</span>
          </Button>
          <NoticeDialog open={noticeOpen} onOpenChange={setNoticeOpen} />
        </>
      ) : null}
    </div>
  );
}
