'use client';

import { CalendarClock, MoonStar, Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { staffService as service } from '@/api/services/staff';
import type { Employee, StaffDay, StaffSchedule } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useCan, useWorkspace } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { BackLink } from '@/shared/finance/parts';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useMoment } from '@/shared/records/use-moment';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { weekdaysFrom } from '@/shared/school-time';
import { QueryView } from '@/shared/shell/query-view';
import { EmploymentBadge } from '@/shared/staff/badges';
import { CorrectionForm } from '@/shared/staff/correction-form';
import { LeaveBalances } from '@/shared/staff/leave-balances';
import { MonthCalendar, MonthCounts } from '@/shared/staff/month-calendar';
import { HistoryList, LoadingCard, MonthSteps } from '@/shared/staff/parts';
import { useEmployee, useStaffMonth } from '@/shared/staff/queries';
import { TaskItem } from '@/shared/staff/task-list';
import { DetailsForm } from './details-form';
import { SalaryTab } from './salary-tab';
import { ScheduleForm } from './schedule-form';
import { TaskForm } from './task-form';

/** One person at work. What each tab shows is what the reader may see, and nothing is hinted at. */
export function EmployeePage({ employeeId, today }: { employeeId: string; today: string }) {
  const t = useTranslations('Hr.employee');
  const query = useEmployee(employeeId);
  return (
    <>
      <BackLink href="/hr/employees">{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard rows={8} />}>
        {(employee) => <Profile employee={employee} today={today} />}
      </QueryView>
    </>
  );
}

function Profile({ employee, today }: { employee: Employee; today: string }) {
  const t = useTranslations('Hr.employee');
  const localized = useLocalized();
  const can = useCan();
  const tabs: { value: string; label: string; content: ReactNode }[] = [
    { value: 'details', label: t('details'), content: <Details employee={employee} /> },
    {
      value: 'schedule',
      label: t('schedule'),
      content: <Schedule employee={employee} today={today} />,
    },
    { value: 'duties', label: t('duties'), content: <Duties employee={employee} today={today} /> },
  ];
  if (can('staff_attendance.view')) {
    tabs.push({
      value: 'attendance',
      label: t('attendance'),
      content: <Attendance employee={employee} thisMonth={today.slice(0, 7)} />,
    });
  }
  tabs.push({
    value: 'leave',
    label: t('leave'),
    content: (
      <Card className="max-w-2xl p-4 md:p-6">
        <LeaveBalances balances={employee.leave} />
      </Card>
    ),
  });
  if (employee.may.salary) {
    tabs.push({
      value: 'salary',
      label: t('salary'),
      content: <SalaryTab employeeId={employee.id} />,
    });
  }
  return (
    <>
      <PageHeader
        title={localized(employee.name)}
        description={[
          employee.employeeId,
          localized(employee.title),
          localized(employee.department),
        ]
          .filter(Boolean)
          .join(' · ')}
        action={
          employee.employmentStatus ? <EmploymentBadge status={employee.employmentStatus} /> : null
        }
      />
      {employee.own ? (
        <Alert tone="info" title={t('own')} className="mb-4">
          {t('ownBody')}
        </Alert>
      ) : null}
      {!employee.complete ? (
        <Alert tone="warning" title={t('incomplete')} className="mb-4">
          {t('incompleteBody')}
        </Alert>
      ) : null}
      <PageTabs label={localized(employee.name)} tabs={tabs} />
    </>
  );
}

function useOpened() {
  const [form, setForm] = useState({ round: 0, open: false });
  return {
    ...form,
    start: () => setForm(({ round }) => ({ round: round + 1, open: true })),
    onOpenChange: (open: boolean) => setForm((now) => ({ ...now, open })),
  };
}

function Details({ employee }: { employee: Employee }) {
  const t = useTranslations('Hr.employee');
  const type = useTranslations('Hr.employmentType');
  const roles = useTranslations('Admin.roles.names');
  const localized = useLocalized();
  const dates = useDates();
  const form = useOpened();
  const { contacts } = employee;
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card>
        <CardHeader
          title={t('details')}
          action={
            employee.may.edit ? (
              <Button variant="secondary" onClick={form.start}>
                <Pencil aria-hidden />
                {t('edit')}
              </Button>
            ) : null
          }
        />
        <div className="grid gap-6 px-4 pb-5 md:px-6">
          <Facts
            items={[
              [t('employeeId'), employee.employeeId],
              [t('position'), localized(employee.title) || '—'],
              [t('department'), localized(employee.department) || '—'],
              [t('type'), employee.employmentType ? type(employee.employmentType) : '—'],
              [t('joined'), employee.joinedOn ? dates.date(employee.joinedOn) : '—'],
              ...(employee.endedOn ? ([[t('ended'), dates.date(employee.endedOn)]] as const) : []),
              [t('roles'), employee.roles.map((role) => roles(role)).join(', ') || '—'],
            ]}
          />
          <section>
            <h3 className="mb-2 font-semibold">{t('contacts')}</h3>
            <Facts
              items={[
                [t('phone'), contacts.phone || '—'],
                [t('email'), contacts.email || '—'],
                [t('address'), contacts.address || '—'],
                [
                  t('emergency'),
                  [contacts.emergencyName, contacts.emergencyPhone].filter(Boolean).join(', ') ||
                    '—',
                ],
              ]}
            />
          </section>
        </div>
      </Card>
      <Card>
        <CardHeader title={t('history')} />
        <div className="px-4 pb-5 md:px-6">
          <HistoryList lines={employee.history} />
        </div>
      </Card>
      {form.round > 0 ? (
        <DetailsForm
          key={form.round}
          employee={employee}
          open={form.open}
          onOpenChange={form.onOpenChange}
        />
      ) : null}
    </div>
  );
}

function Schedule({ employee, today }: { employee: Employee; today: string }) {
  const t = useTranslations('Hr.employee');
  const dates = useDates();
  const localized = useLocalized();
  const moment = useMoment();
  const form = useOpened();
  const { schedule, schedules } = employee;
  const others = schedules.filter(({ id }) => id !== schedule?.id);
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader
          title={t('currentSchedule')}
          description={schedule ? t('from', { date: dates.date(schedule.from) }) : undefined}
          action={
            employee.may.schedule ? (
              <Button variant="secondary" onClick={form.start}>
                <CalendarClock aria-hidden />
                {t('newSchedule')}
              </Button>
            ) : null
          }
        />
        <div className="px-4 pb-5 md:px-6">
          {schedule ? (
            <WeekTable schedule={schedule} />
          ) : (
            <p className="text-ink-secondary">{t('noSchedule')}</p>
          )}
        </div>
      </Card>
      <Card>
        <CardHeader title={t('otherSchedules')} description={t('otherSchedulesBody')} />
        {others.length === 0 ? (
          <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noOtherSchedules')}</p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {others.map((row) => (
              <li key={row.id} className="px-4 py-4 md:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{t('from', { date: dates.date(row.from) })}</h3>
                  {row.from > today ? <Badge tone="info">{t('coming')}</Badge> : null}
                </div>
                <p className="mb-2 text-label text-ink-secondary">
                  {localized(row.setBy)}, {moment(row.setAt)}
                  {row.note ? ` · ${row.note}` : ''}
                </p>
                <WeekTable schedule={row} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {form.round > 0 ? (
        <ScheduleForm
          key={form.round}
          employee={employee}
          today={today}
          open={form.open}
          onOpenChange={form.onOpenChange}
        />
      ) : null}
    </div>
  );
}

function WeekTable({ schedule }: { schedule: StaffSchedule }) {
  const t = useTranslations('Hr.employee');
  const names = useWeekdays();
  const dates = useDates();
  const { weekStartsOn } = useWorkspace().institution;
  return (
    <dl className="divide-y divide-line">
      {weekdaysFrom(weekStartsOn).map((weekday) => {
        const duty = schedule.days.find((day) => day.weekday === weekday);
        return (
          <div key={weekday} className="flex items-center justify-between gap-4 py-2">
            <dt>{names[weekday]}</dt>
            <dd
              className={
                duty ? 'flex items-center gap-1.5 font-semibold tabular-nums' : 'text-ink-secondary'
              }
            >
              {duty ? (
                <>
                  {duty.endsAt <= duty.startsAt ? (
                    <>
                      <MoonStar className="size-4" aria-hidden />
                      <span className="sr-only">{t('overnight')}</span>
                    </>
                  ) : null}
                  {dates.clock(duty.startsAt)} – {dates.clock(duty.endsAt)}
                </>
              ) : (
                t('dayOff')
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Duties({ employee, today }: { employee: Employee; today: string }) {
  const t = useTranslations('Hr.employee');
  const form = useOpened();
  return (
    <Card>
      <CardHeader
        title={t('duties')}
        description={t('dutiesBody')}
        action={
          employee.may.assign ? (
            <Button variant="secondary" onClick={form.start}>
              <Plus aria-hidden />
              {t('assign')}
            </Button>
          ) : null
        }
      />
      {employee.responsibilities.length === 0 ? (
        <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noDuties')}</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {employee.responsibilities.map((task) => (
            <TaskItem key={task.id} task={task} />
          ))}
        </ul>
      )}
      {form.round > 0 ? (
        <TaskForm
          key={form.round}
          employee={employee}
          today={today}
          open={form.open}
          onOpenChange={form.onOpenChange}
        />
      ) : null}
    </Card>
  );
}

function Attendance({ employee, thisMonth }: { employee: Employee; thisMonth: string }) {
  const can = useCan();
  const [month, setMonth] = useState(thisMonth);
  const [form, setForm] = useState<{ day: StaffDay | null; open: boolean; round: number }>({
    day: null,
    open: false,
    round: 0,
  });
  const query = useStaffMonth(employee.id, month);
  const ask = useChange(service.correctFor);
  return (
    <div className="grid grid-cols-1 gap-4">
      <MonthSteps month={month} latest={thisMonth} onChange={setMonth} />
      <QueryView query={query} loading={<LoadingCard rows={8} />}>
        {(book) => (
          <>
            <MonthCounts summary={book.summary} />
            <MonthCalendar
              key={book.month}
              book={book}
              onCorrect={
                can('staff_attendance.manage')
                  ? (day) => setForm(({ round }) => ({ day, open: true, round: round + 1 }))
                  : undefined
              }
            />
          </>
        )}
      </QueryView>
      {form.day ? (
        <CorrectionForm
          key={form.round}
          day={form.day}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          send={(body) => ask.mutateAsync({ ...body, employeeId: employee.id })}
        />
      ) : null}
    </div>
  );
}
