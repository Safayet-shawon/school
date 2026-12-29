'use client';

import { CalendarDays, ChevronRight, ListChecks, MoonStar, Plane, ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { StaffHome } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { DayBadge, SettlementBadge } from '@/shared/staff/badges';
import { LoadingCard, useClock, useShiftText } from '@/shared/staff/parts';
import { MonthCounts } from '@/shared/staff/month-calendar';
import { TaskItem } from '@/shared/staff/task-list';
import { useMyWork, useRefreshMine } from './queries';
import { LeaveBalances } from '@/shared/staff/leave-balances';

/** Today first, then what is coming. Everything here is about the person who is signed in. */
export function MyWorkPage() {
  const t = useTranslations('Hr.my');
  const query = useMyWork();
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView query={query} loading={<LoadingCard rows={8} />}>
        {(home) => <Home home={home} />}
      </QueryView>
    </>
  );
}

function Home({ home }: { home: StaffHome }) {
  const t = useTranslations('Hr.my');
  const { workspace } = useWorkspace();
  const refresh = useRefreshMine();
  const base = `/${workspace.slug}/my-work`;
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="grid grid-cols-1 gap-4">
        <Today home={home} base={base} />
        <Card>
          <CardHeader
            title={t('month')}
            action={
              <Button asChild size="sm" variant="secondary">
                <Link href={`${base}/attendance`}>
                  <CalendarDays aria-hidden />
                  {t('seeMonth')}
                </Link>
              </Button>
            }
          />
          <div className="px-4 pb-5 md:px-6">
            <MonthCounts summary={home.month} />
          </div>
        </Card>
        <Card>
          <CardHeader
            title={t('tasks')}
            action={
              <Button asChild size="sm" variant="secondary">
                <Link href={`${base}/tasks`}>{t('allTasks')}</Link>
              </Button>
            }
          />
          {home.tasks.length === 0 ? (
            <p className="flex items-center gap-2 px-4 pb-5 text-ink-secondary md:px-6">
              <ListChecks className="size-5" aria-hidden />
              {t('noTasks')}
            </p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {home.tasks.map((task) => (
                <TaskItem key={task.id} task={task} mine onDone={refresh} />
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-4">
        <Upcoming home={home} />
        <Card>
          <CardHeader
            title={t('leave')}
            description={
              home.waiting.leave > 0 ? t('leaveWaiting', { count: home.waiting.leave }) : undefined
            }
          />
          <div className="grid gap-4 px-4 pb-5 md:px-6">
            <LeaveBalances balances={home.balances} />
            <Button asChild variant="secondary">
              <Link href={`${base}/leave`}>
                <Plane aria-hidden />
                {t('askLeave')}
              </Link>
            </Button>
          </div>
        </Card>
        <Payslip home={home} base={base} />
      </div>
    </div>
  );
}

function Today({ home, base }: { home: StaffHome; base: string }) {
  const t = useTranslations('Hr.my');
  const format = useFormat();
  const localized = useLocalized();
  const clock = useClock();
  const shift = useShiftText();
  const { today } = home;
  return (
    <Card className="p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-heading font-semibold">
          {format.dateTime(new Date(`${today.date}T12:00:00Z`), 'weekday', { timeZone: 'UTC' })}
        </h2>
        <DayBadge status={today.status} />
      </div>
      <p className="mt-1 text-lead">
        {today.leave
          ? t('onLeave', { type: localized(today.leave) })
          : today.shift
            ? t('dutyToday', { hours: shift(today.shift, today.date) })
            : t('freeToday')}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-control bg-canvas p-3">
          <dt className="text-label text-ink-secondary">{t('arrived')}</dt>
          <dd className="text-title font-semibold tabular-nums">
            {clock(today.firstIn, today.date)}
          </dd>
        </div>
        <div className="rounded-control bg-canvas p-3">
          <dt className="text-label text-ink-secondary">{t('left')}</dt>
          <dd className="text-title font-semibold tabular-nums">
            {clock(today.lastOut, today.date)}
          </dd>
        </div>
      </dl>
      {home.waiting.corrections > 0 ? (
        <Link
          href={`${base}/attendance`}
          className="mt-3 inline-flex min-h-11 items-center text-label font-semibold text-primary hover:underline"
        >
          {t('correctionsWaiting', { count: home.waiting.corrections })}
        </Link>
      ) : null}
    </Card>
  );
}

function Upcoming({ home }: { home: StaffHome }) {
  const t = useTranslations('Hr.my');
  const month = useTranslations('Hr.month');
  const format = useFormat();
  const localized = useLocalized();
  const shift = useShiftText();
  return (
    <Card>
      <CardHeader title={t('upcoming')} />
      <ul className="divide-y divide-line border-t border-line">
        {home.upcoming.map((day) => (
          <li
            key={day.date}
            className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-2.5 md:px-6"
          >
            <span className="text-label">
              {format.dateTime(new Date(`${day.date}T12:00:00Z`), 'weekday', { timeZone: 'UTC' })}
            </span>
            {day.leave ? (
              <span className="font-semibold">{localized(day.leave)}</span>
            ) : day.shift ? (
              <span className="flex items-center gap-1.5 font-semibold tabular-nums">
                {day.shift.overnight ? <MoonStar className="size-4" aria-hidden /> : null}
                {shift(day.shift, day.date)}
              </span>
            ) : (
              <span className="text-label text-ink-secondary">
                {month(`closed_${day.closed ?? 'free'}`)}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Payslip({ home, base }: { home: StaffHome; base: string }) {
  const t = useTranslations('Hr.my');
  const money = useMoney();
  const monthName = useMonthName();
  const slip = home.latestPayslip;
  return (
    <Card>
      <CardHeader title={t('payslip')} />
      {slip ? (
        <Link
          href={`${base}/payslips/${slip.runId}`}
          className="flex items-center gap-3 border-t border-line px-4 py-4 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
        >
          <ReceiptText className="size-5 shrink-0 text-ink-muted" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{monthName(slip.month)}</span>
            <span className="block tabular-nums">{money(slip.netMinor)}</span>
          </span>
          <SettlementBadge status={slip.settlement} />
          <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
        </Link>
      ) : (
        <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noPayslip')}</p>
      )}
    </Card>
  );
}
