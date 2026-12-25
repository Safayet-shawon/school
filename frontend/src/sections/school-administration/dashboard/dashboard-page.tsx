'use client';

import { Download, Megaphone } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormat } from '@/i18n/use-format';
import { useState } from 'react';
import { Button } from '@/design-system/components/button';
import { Skeleton } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useCan } from '@/platform/workspace-context';
import { NoticeDialog } from '@/shared/notices/notice-dialog';
import { ActivityCard } from './activity-card';
import { ApprovalsCard } from './approvals-card';
import { AttendanceCard } from './attendance-card';
import { NoticesCard } from '@/shared/notices/notices-card';
import { useSchoolDay } from '@/shared/school-day';

import { SchoolDayPanel } from './school-day-panel';
import { StaffCard } from './staff-card';
import { SummaryStrip } from './summary-strip';
import { useAttendanceDownload } from './use-attendance-download';

export function DashboardPage() {
  const t = useTranslations('Dashboard');
  const format = useFormat();
  const { data: day, error } = useSchoolDay();
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <Text as="h1" variant="title">
            {t('title')}
          </Text>
          {day ? (
            <Text tone="secondary">{format.dateTime(new Date(day.now), 'fullDate')}</Text>
          ) : error ? null : (
            <Skeleton className="my-1 h-4 w-52" />
          )}
        </div>
        <QuickActions />
      </div>
      <SchoolDayPanel />
      <SummaryStrip />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-5">
          <AttendanceCard />
          <ApprovalsCard />
        </div>
        <div className="grid min-w-0 gap-5 md:max-xl:grid-cols-2 md:max-xl:items-start">
          <NoticesCard className="md:max-xl:col-span-2" />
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
  return (
    <div role="group" aria-label={t('title')} className="flex w-full gap-2 sm:w-auto">
      {can('attendance.export') ? (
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
      {can('notices.publish') ? (
        <Button onClick={() => setNoticeOpen(true)} className="max-sm:flex-1">
          <Megaphone aria-hidden />
          {t('notice')}
        </Button>
      ) : null}
      {can('attendance.export') ? (
        <Button
          variant="secondary"
          size="icon"
          aria-label={t('download')}
          loading={download.isPending}
          onClick={() => download.mutate('all')}
          className="sm:hidden"
        >
          {download.isPending ? null : <Download aria-hidden />}
        </Button>
      ) : null}
      <NoticeDialog open={noticeOpen} onOpenChange={setNoticeOpen} />
    </div>
  );
}
