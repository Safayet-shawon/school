'use client';

import { CalendarDays } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { StaffDayRow, StaffMonthRow } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { Field } from '@/design-system/components/field';
import { SkeletonRows } from '@/design-system/components/states';
import { useFormat } from '@/i18n/use-format';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { DayBadge } from '@/shared/staff/badges';
import {
  Count,
  MonthInput,
  PersonLine,
  useClock,
  useHours,
  useShiftText,
} from '@/shared/staff/parts';
import { useStaffDay, useStaffMonths } from '@/shared/staff/queries';
import { dailyKeys, dailyQueryOf, monthlyKeys, monthlyQueryOf } from '@/shared/staff/query';
import { ExportButton } from './export-button';
import { useDepartments } from './use-departments';

const statuses = [
  'present',
  'working',
  'late',
  'absent',
  'incomplete',
  'on_leave',
  'scheduled',
  'off',
  'not_recorded',
] as const;

/** Attendance of staff. It has nothing to do with the registers of students. */
export function AttendancePage() {
  const t = useTranslations('Hr.attendance');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'day', label: t('daily'), content: <Daily /> },
          { value: 'month', label: t('monthly'), content: <Monthly /> },
        ]}
      />
    </>
  );
}

const personHref = (row: { employee: { id: string } }) =>
  `/hr/employees/${row.employee.id}?tab=attendance`;

function Daily() {
  const t = useTranslations('Hr.attendance');
  const month = useTranslations('Hr.month');
  const words = useTranslations('Hr.dayStatus');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const format = useFormat();
  const clock = useClock();
  const hours = useHours();
  const shift = useShiftText();
  const list = useUrlList(dailyKeys);
  const query = useStaffDay(dailyQueryOf(list.query));
  const departments = useDepartments(query.data?.departments);
  const counts = query.data?.counts;
  const columns: Column<StaffDayRow>[] = [
    {
      key: 'person',
      header: t('person'),
      role: 'lead',
      cell: (row) => <PersonLine person={row.employee} href={personHref(row)} />,
    },
    { key: 'duty', header: t('duty'), cell: ({ day }) => shift(day.shift, day.date) },
    { key: 'in', header: month('in'), cell: ({ day }) => clock(day.firstIn, day.date) },
    { key: 'out', header: month('out'), cell: ({ day }) => clock(day.lastOut, day.date) },
    {
      key: 'worked',
      header: month('worked'),
      cell: ({ day }) => (day.workedMinutes > 0 ? hours(day.workedMinutes) : '—'),
    },
    {
      key: 'status',
      header: admin('status'),
      cell: ({ day }) => (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <DayBadge status={day.status} />
          {day.lateMinutes > 0 ? (
            <span className="text-label">{t('lateBy', { time: hours(day.lateMinutes) })}</span>
          ) : null}
          {day.earlyMinutes > 0 ? (
            <span className="text-label">{t('earlyBy', { time: hours(day.earlyMinutes) })}</span>
          ) : null}
        </span>
      ),
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-4">
      {counts ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
          {(
            [
              'expected',
              'present',
              'working',
              'late',
              'absent',
              'onLeave',
              'incomplete',
              'scheduled',
            ] as const
          ).map((key) => (
            <Count
              key={key}
              label={t(`count_${key}`)}
              value={format.number(counts[key])}
              tone={
                counts[key] === 0
                  ? undefined
                  : key === 'absent' || key === 'incomplete'
                    ? 'danger'
                    : key === 'late'
                      ? 'warning'
                      : undefined
              }
            />
          ))}
        </div>
      ) : null}
      <Card>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            { key: 'date', label: t('date'), kind: 'day' },
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: statuses.map((value) => ({ value, label: words(value) })),
            },
            departments,
          ]}
          // The day the page opens with is chosen by the school's clock, so it is shown as well.
          values={{ ...list.values, date: list.values.date ?? query.data?.date }}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        >
          <ExportButton report="attendance_daily" query={list.query} />
        </ListToolbar>
        <QueryView query={query} loading={<SkeletonRows rows={8} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={CalendarDays}
                title={t('none')}
              />
            ) : (
              <>
                <DataTable
                  caption={t('daily')}
                  columns={columns}
                  rows={data.items}
                  getKey={(row) => row.employee.id}
                />
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
    </div>
  );
}

function Monthly() {
  const t = useTranslations('Hr.attendance');
  const month = useTranslations('Hr.month');
  const common = useTranslations('Common');
  const format = useFormat();
  const hours = useHours();
  const list = useUrlList(monthlyKeys);
  const query = useStaffMonths(monthlyQueryOf(list.query));
  const departments = useDepartments(query.data?.departments);
  const columns: Column<StaffMonthRow>[] = [
    {
      key: 'person',
      header: t('person'),
      role: 'lead',
      cell: (row) => <PersonLine person={row.employee} href={personHref(row)} />,
    },
    ...(['dutyDays', 'presentDays', 'lateDays', 'absentDays', 'incompleteDays'] as const).map(
      (key) => ({
        key,
        header: month(key),
        cell: ({ summary }: StaffMonthRow) => format.number(summary[key]),
      }),
    ),
    {
      key: 'leave',
      header: month('leaveDays'),
      cell: ({ summary }) => format.number(summary.paidLeaveDays + summary.unpaidLeaveDays),
    },
    {
      key: 'worked',
      header: month('worked'),
      cell: ({ summary }) => hours(summary.workedMinutes),
    },
  ];
  return (
    <Card>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
        filters={[departments]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      >
        <Field label={t('month')} className="max-sm:w-full">
          <MonthInput
            value={list.values.month ?? query.data?.month ?? ''}
            onChange={(event) => list.setValue('month', event.target.value || undefined)}
          />
        </Field>
        <ExportButton report="attendance_monthly" query={list.query} />
      </ListToolbar>
      <QueryView query={query} loading={<SkeletonRows rows={8} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={CalendarDays}
              title={t('none')}
            />
          ) : (
            <>
              <DataTable
                caption={t('monthly')}
                columns={columns}
                rows={data.items}
                getKey={(row) => row.employee.id}
              />
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </>
          )
        }
      </QueryView>
    </Card>
  );
}
