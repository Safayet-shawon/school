'use client';

import { Clock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Shift } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { firstRecords } from '../kit/first-view';
import { PageHeader } from '../kit/page-header';
import { useRecords } from '../kit/queries';
import { RecordName, RecordsPanel } from '../kit/records-panel';
import { useDates } from '../kit/use-dates';

const ShiftForm = whenOpened(() => import('./shift-form').then((module) => module.ShiftForm));

export function ShiftsPage() {
  const t = useTranslations('Admin.shifts');
  const localized = useLocalized();
  const dates = useDates();
  const shifts = useRecords('shifts', firstRecords());
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      {shifts.data && shifts.data.items.length > 0 ? (
        <SchoolDay shifts={shifts.data.items} />
      ) : null}
      <RecordsPanel
        resource="shifts"
        title={t('title')}
        icon={Clock}
        addLabel={t('add')}
        empty={t('empty')}
        emptyBody={t('emptyBody')}
        nameOf={(row) => localized(row.name)}
        Form={ShiftForm}
        columns={[
          {
            key: 'name',
            header: t('name'),
            role: 'lead',
            cell: (row) => <RecordName name={localized(row.name)} code={row.code} />,
          },
          {
            key: 'hours',
            header: t('hours'),
            cell: (row) => dates.hours(row.startsAt, row.endsAt),
          },
          {
            key: 'attendance',
            header: t('attendance'),
            cell: (row) => (
              <ul>
                {row.attendanceSessions.map((session) => (
                  <li key={session.opensAt}>
                    {localized(session.name)}{' '}
                    <span className="text-label text-ink-muted">
                      {dates.hours(session.opensAt, session.closesAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ),
          },
        ]}
      />
    </>
  );
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** All shifts on one clock, so an overlap or a gap is seen at once. */
function SchoolDay({ shifts }: { shifts: readonly Shift[] }) {
  const t = useTranslations('Admin.shifts');
  const localized = useLocalized();
  const dates = useDates();
  const from = Math.floor(Math.min(...shifts.map((item) => minutes(item.startsAt))) / 60) * 60;
  const to = Math.ceil(Math.max(...shifts.map((item) => minutes(item.endsAt))) / 60) * 60;
  const at = (time: string) => ((minutes(time) - from) / (to - from)) * 100;
  const step = to - from > 480 ? 120 : 60;
  const marks = Array.from(
    { length: Math.floor((to - from) / step) + 1 },
    (_, i) => from + i * step,
  );
  return (
    <Card className="mb-4">
      <CardHeader title={t('day')} />
      <div className="px-4 pb-4 md:px-6">
        <ul className="grid gap-2">
          {shifts.map((shift) => (
            <li key={shift.id} className="relative h-13 rounded-control bg-canvas">
              <div
                className="absolute inset-y-0 grid content-center overflow-hidden rounded-control bg-primary-soft px-3"
                style={{
                  left: `${at(shift.startsAt)}%`,
                  width: `${at(shift.endsAt) - at(shift.startsAt)}%`,
                }}
              >
                <p className="truncate text-label font-semibold text-primary">
                  {localized(shift.name)}
                </p>
              </div>
              {shift.attendanceSessions.map((session) => (
                <span
                  key={session.opensAt}
                  title={`${localized(session.name)}, ${dates.hours(session.opensAt, session.closesAt)}`}
                  className="absolute bottom-0 h-1.5 rounded-full bg-primary"
                  style={{
                    left: `${at(session.opensAt)}%`,
                    width: `${at(session.closesAt) - at(session.opensAt)}%`,
                  }}
                />
              ))}
            </li>
          ))}
        </ul>
        <ol aria-hidden className="relative mt-1.5 h-5 text-caption text-ink-muted">
          {marks.map((mark, index) => (
            <li
              key={mark}
              className={`absolute whitespace-nowrap ${index === 0 ? '' : mark === to ? '-translate-x-full' : '-translate-x-1/2 max-sm:even:hidden'}`}
              style={{ left: `${((mark - from) / (to - from)) * 100}%` }}
            >
              {dates.clock(`${String(Math.floor(mark / 60) % 24).padStart(2, '0')}:00`)}
            </li>
          ))}
        </ol>
        <p className="mt-2 flex items-center gap-2 text-caption text-ink-secondary">
          <span aria-hidden className="h-1.5 w-5 rounded-full bg-primary" />
          {t('attendance')}
        </p>
      </div>
    </Card>
  );
}
