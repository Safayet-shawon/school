'use client';

import {
  Banknote,
  ChevronRight,
  CircleCheck,
  Fingerprint,
  ListChecks,
  ListRestart,
  Plane,
  UserRoundPen,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { HrOverview } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { DayBadge, PayrollBadge } from '@/shared/staff/badges';
import { Count, LoadingCard, PersonLine, useHours } from '@/shared/staff/parts';
import { useHrOverview } from '@/shared/staff/queries';

/** What needs somebody today stands first. Numbers lead to the people they were counted from. */
export function HrHome() {
  const t = useTranslations('Hr.home');
  const query = useHrOverview();
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView query={query} loading={<LoadingCard rows={8} />}>
        {(overview) => <Overview overview={overview} />}
      </QueryView>
    </>
  );
}

function Overview({ overview }: { overview: HrOverview }) {
  const t = useTranslations('Hr.home');
  const format = useFormat();
  const dates = useDates();
  const localized = useLocalized();
  const attendance = useTranslations('Hr.attendance');
  const hours = useHours();
  const { today, exceptions, onLeave, date } = overview;
  const day = (status: string) => `/hr/attendance?status=${status}`;
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid grid-cols-1 gap-4">
        <Card>
          <CardHeader title={t('today')} description={dates.date(date)} />
          <div className="grid grid-cols-2 gap-2.5 px-4 pb-5 sm:grid-cols-3 md:px-6">
            <Count
              label={t('working')}
              value={format.number(today.working + today.present)}
              href="/hr/attendance"
            />
            <Count
              label={t('late')}
              value={format.number(today.late)}
              href="/hr/attendance"
              tone={today.late > 0 ? 'warning' : undefined}
            />
            <Count
              label={t('absent')}
              value={format.number(today.absent)}
              href={day('absent')}
              tone={today.absent > 0 ? 'danger' : undefined}
            />
            <Count
              label={t('onLeave')}
              value={format.number(today.onLeave)}
              href={day('on_leave')}
            />
            <Count
              label={t('scheduled')}
              value={format.number(today.scheduled)}
              href={day('scheduled')}
            />
            <Count
              label={t('employees')}
              value={format.number(overview.employees)}
              href="/hr/employees"
            />
          </div>
        </Card>
        <Card>
          <CardHeader title={t('exceptions')} description={t('exceptionsBody')} />
          {exceptions.length === 0 ? (
            <AllDone>{t('noExceptions')}</AllDone>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {exceptions.map(({ employee, day: row }) => (
                <li
                  key={`${employee.id}-${row.date}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 md:px-6"
                >
                  <PersonLine
                    person={employee}
                    href={`/hr/employees/${employee.id}?tab=attendance`}
                  />
                  <span className="flex flex-wrap items-center gap-2">
                    {row.date === date ? null : (
                      <span className="text-label text-ink-secondary">{dates.date(row.date)}</span>
                    )}
                    {row.lateMinutes > 0 ? (
                      <span className="text-label text-ink-secondary">
                        {attendance('lateBy', { time: hours(row.lateMinutes) })}
                      </span>
                    ) : null}
                    {row.status === 'scheduled' ? (
                      <Badge tone="warning">{t('notHere')}</Badge>
                    ) : (
                      <DayBadge status={row.status} />
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4">
        <Waiting overview={overview} />
        <Payroll overview={overview} />
        {onLeave.length > 0 ? (
          <Card>
            <CardHeader title={t('awayToday')} />
            <ul className="divide-y divide-line border-t border-line">
              {onLeave.map((person) => (
                <li key={person.id} className="px-4 py-3 md:px-6">
                  <span className="font-semibold">{localized(person.name)}</span>
                  <span className="block text-label text-ink-secondary">
                    {localized(person.title)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function AllDone({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 px-4 pb-5 text-ink-secondary md:px-6">
      <CircleCheck className="size-5 text-success" aria-hidden />
      {children}
    </p>
  );
}

function Waiting({ overview }: { overview: HrOverview }) {
  const t = useTranslations('Hr.home');
  const can = useCan();
  const { waiting } = overview;
  const rows: { key: string; label: string; count: number; href: string; icon: LucideIcon }[] = [
    {
      key: 'corrections',
      label: t('corrections', { count: waiting.corrections }),
      count: can('staff_attendance.view') ? waiting.corrections : 0,
      href: '/hr/attendance/corrections?status=pending',
      icon: ListRestart,
    },
    {
      key: 'leave',
      label: t('leave', { count: waiting.leave }),
      count: can('staff_leave.decide') ? waiting.leave : 0,
      href: '/hr/leave?status=pending',
      icon: Plane,
    },
    {
      key: 'clock',
      label: t('clock', { count: waiting.clockEvents }),
      count: can('staff_attendance.view') ? waiting.clockEvents : 0,
      href: '/hr/attendance/events?status=clock_difference',
      icon: Fingerprint,
    },
    {
      key: 'device',
      label: t('device', { count: waiting.deviceProblems }),
      count: can('staff_attendance.view') ? waiting.deviceProblems : 0,
      href: `/hr/attendance/events?date=${overview.date}`,
      icon: Fingerprint,
    },
    {
      key: 'tasks',
      label: t('tasks', { count: overview.tasksOverdue }),
      count: overview.tasksOverdue,
      href: '/hr/duties',
      icon: ListChecks,
    },
    {
      key: 'details',
      label: t('details', { count: overview.detailsMissing }),
      count: overview.detailsMissing,
      href: '/hr/employees?complete=no',
      icon: UserRoundPen,
    },
  ];
  const open = rows.filter(({ count }) => count > 0);
  return (
    <Card>
      <CardHeader title={t('waiting')} />
      {open.length === 0 ? (
        <AllDone>{t('nothingWaits')}</AllDone>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {open.map(({ key, label, href, icon: Icon }) => (
            <li key={key}>
              <Link
                href={href}
                className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
              >
                <Icon className="size-5 shrink-0 text-ink-muted" aria-hidden />
                <span className="flex-1 font-semibold">{label}</span>
                <ChevronRight className="size-4 text-ink-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Payroll({ overview }: { overview: HrOverview }) {
  const t = useTranslations('Hr.home');
  const money = useMoney();
  const monthName = useMonthName();
  const can = useCan();
  if (!overview.payroll) return null;
  const { nextMonth, latest } = overview.payroll;
  return (
    <Card>
      <CardHeader title={t('payroll')} />
      <div className="grid grid-cols-1 gap-3 px-4 pb-5 md:px-6">
        {latest ? (
          <Link
            href={`/hr/payroll/${latest.id}`}
            className="flex items-center gap-3 rounded-control border border-line p-3 hover:border-primary-line"
          >
            {/* On a narrow phone the state moves below the month. */}
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex-1">
                <span className="block font-semibold">{monthName(latest.month)}</span>
                <span className="block tabular-nums">{money(latest.netMinor)}</span>
              </span>
              <PayrollBadge status={latest.status} />
            </span>
            <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
          </Link>
        ) : null}
        {nextMonth && can('payroll.prepare') ? (
          <Button asChild className="h-auto min-h-11 py-2 text-center whitespace-normal">
            <Link href="/hr/payroll/new">
              <Banknote aria-hidden />
              {t('prepare', { month: monthName(nextMonth) })}
            </Link>
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
