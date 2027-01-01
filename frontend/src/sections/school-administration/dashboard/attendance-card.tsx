'use client';

import { CalendarX2, Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormat } from '@/i18n/use-format';
import { useState } from 'react';
import type { AttendanceReport, ShiftFilter } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Skeleton, StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { reachesShift, scopesOf } from '@/platform/access/permissions';
import { useCan, useWorkspace } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { AttendanceChart } from './attendance-chart';
import { useAttendance } from './queries';
import { useAttendanceDownload } from './use-attendance-download';

export function AttendanceCard({ className }: { className?: string }) {
  const t = useTranslations('Dashboard.attendance');
  const format = useFormat();
  const localized = useLocalized();
  const { session } = useWorkspace();
  const mayExport = useCan()('attendance.export');
  const [shift, setShift] = useState<ShiftFilter>(() => {
    const own = scopesOf(session, 'attendance.view').find((scope) => scope.kind === 'shift');
    return own && !reachesShift(session, 'attendance.view', 'all') ? own.shift : 'all';
  });
  const [asTable, setAsTable] = useState(false);
  const query = useAttendance(shift);
  const download = useAttendanceDownload();
  const options = [
    ...(reachesShift(session, 'attendance.view', 'all')
      ? [{ value: 'all', label: t('shift_all') }]
      : []),
    ...(query.data?.shifts ?? []).map(({ id, name }) => ({ value: id, label: localized(name) })),
  ];

  return (
    <Card aria-labelledby="attendance-title" className={className}>
      <CardHeader
        className="flex-wrap"
        titleId="attendance-title"
        title={t('title')}
        description={t('description', { days: format.number(query.data?.days.length || 12) })}
        action={
          <Segmented label={t('shift')} value={shift} onValueChange={setShift} options={options} />
        }
      />
      <QueryView query={query} loading={<ChartSkeleton />}>
        {(report) =>
          report.days.length === 0 ? (
            <StateMessage icon={CalendarX2} title={t('empty')} description={t('emptyBody')} />
          ) : (
            <div
              aria-busy={query.isPlaceholderData}
              className="transition-opacity duration-(--dur-base) aria-busy:opacity-60"
            >
              {asTable ? <DaysTable report={report} /> : <AttendanceChart report={report} />}
              <div className="flex justify-between px-2 pt-1 md:px-4">
                <Button variant="ghost" size="sm" onClick={() => setAsTable(!asTable)}>
                  {asTable ? t('showChart') : t('showTable')}
                </Button>
                {mayExport ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="sm:hidden"
                    loading={download.isPending}
                    onClick={() => download.mutate(shift)}
                  >
                    {download.isPending ? null : <Download aria-hidden />}
                    {t('download')}
                  </Button>
                ) : null}
              </div>
              <ClassList report={report} />
            </div>
          )
        }
      </QueryView>
    </Card>
  );
}

function ChartSkeleton() {
  const common = useTranslations('Common');
  return (
    <div role="status" aria-label={common('loading')} className="px-4 pb-6 md:px-6">
      <Skeleton className="h-9 w-24" />
      <Skeleton className="mt-4 h-48 sm:h-60" />
      <div className="mt-14 space-y-5">
        {Array.from({ length: 7 }, (_, index) => (
          <Skeleton key={index} className="h-5" />
        ))}
      </div>
    </div>
  );
}

function DaysTable({ report }: { report: AttendanceReport }) {
  const t = useTranslations('Dashboard.attendance');
  const format = useFormat();
  return (
    <DataTable
      caption={t('title')}
      rows={[...report.days].reverse()}
      getKey={(day) => day.date}
      columns={[
        {
          key: 'date',
          header: t('date'),
          role: 'lead',
          cell: (day) => format.dateTime(new Date(`${day.date}T12:00:00+06:00`), 'weekday'),
        },
        {
          key: 'present',
          header: t('present'),
          align: 'end',
          cell: (day) => format.number(day.present),
        },
        {
          key: 'enrolled',
          header: t('enrolled'),
          align: 'end',
          cell: (day) => format.number(day.enrolled),
        },
        {
          key: 'rate',
          header: t('rate'),
          align: 'end',
          cell: (day) => format.number(day.present / day.enrolled, 'percent'),
        },
      ]}
    />
  );
}

/** The classes that need attention come first, so a phone starts with those alone. */
const shownOnPhones = 3;

function ClassList({ report }: { report: AttendanceReport }) {
  const t = useTranslations('Dashboard.attendance');
  const format = useFormat();
  const localized = useLocalized();
  const [all, setAll] = useState(false);
  const classes = report.classes
    .map((item) => ({ ...item, rate: item.present / item.enrolled }))
    .sort((a, b) => a.rate - b.rate);
  return (
    <div className="mx-4 mt-3 border-t border-line pt-4 pb-5 md:mx-6">
      <h3 className="font-semibold">
        {t('byClass')}{' '}
        <span className="ml-1 text-label font-normal text-ink-muted">{t('byClassNote')}</span>
      </h3>
      <ul className="mt-2">
        {classes.map((item, index) => (
          <li
            key={item.id}
            className={cn(
              'grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-2 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto]',
              index >= shownOnPhones && !all && 'max-sm:hidden',
            )}
          >
            <span className="flex flex-wrap items-center gap-x-2">
              {localized(item.name)}
              {item.rate < report.target ? <Badge tone="warning">{t('belowTarget')}</Badge> : null}
            </span>
            <span className="text-label tabular-nums sm:order-last sm:min-w-32 sm:text-right">
              <span className="font-semibold">{format.number(item.rate, 'percent')}</span>{' '}
              <span className="text-ink-muted">
                {format.number(item.present)}/{format.number(item.enrolled)}
              </span>
            </span>
            <span aria-hidden className="col-span-2 h-2 rounded-r-xs bg-primary-soft sm:col-span-1">
              <span
                className="block size-full origin-left rounded-r-xs bg-primary transition-transform duration-(--dur-slow) ease-out"
                style={{ transform: `scaleX(${item.rate})` }}
              />
            </span>
          </li>
        ))}
      </ul>
      {classes.length > shownOnPhones ? (
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-2 w-full sm:hidden"
        >
          {all ? t('showFewer') : t('showAll', { count: classes.length })}
        </Button>
      ) : null}
    </div>
  );
}
