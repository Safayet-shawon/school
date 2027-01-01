'use client';

import { CalendarDays } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useFormat } from '@/i18n/use-format';
import { PageHeader } from '../records/page-header';
import { QueryView } from '../shell/query-view';
import { EventLine } from './event-line';
import { CardSkeleton, WithDay } from './parts';
import { useFamilyCalendar } from './queries';
import { firstRanges } from './ranges';

type View = 'coming' | 'earlier';

/** Holidays, examinations and events. Deadlines for the staff are not part of it. */
export function CalendarPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.calendar');
  return (
    <>
      <PageHeader title={shell('nav_own_calendar')} description={t('about')} />
      <WithDay>{({ date }) => <Calendar today={date} />}</WithDay>
    </>
  );
}

function Calendar({ today }: { today: string }) {
  const t = useTranslations('Portal.calendar');
  const format = useFormat();
  const [view, setView] = useState<View>('coming');
  const query = useFamilyCalendar(firstRanges.year(today));
  return (
    <QueryView query={query} loading={<CardSkeleton />}>
      {({ events }) => {
        const shown = events.filter((row) => row.endsOn >= today === (view === 'coming'));
        const months = Map.groupBy(view === 'coming' ? shown : shown.toReversed(), (row) =>
          row.startsOn.slice(0, 7),
        );
        return (
          <Card className="max-w-3xl">
            <div className="border-b border-line px-4 py-3 md:px-6">
              <Segmented<View>
                label={t('show')}
                value={view}
                onValueChange={setView}
                options={[
                  { value: 'coming', label: t('coming') },
                  { value: 'earlier', label: t('earlier') },
                ]}
              />
            </div>
            {shown.length === 0 ? (
              <StateMessage icon={CalendarDays} title={t('none')} description={t('noneBody')} />
            ) : (
              [...months].map(([month, rows]) => (
                <section key={month} aria-labelledby={`month-${month}`}>
                  <h2
                    id={`month-${month}`}
                    className="bg-canvas px-4 py-2 text-label font-semibold text-ink-secondary md:px-6"
                  >
                    {format.dateTime(new Date(`${month}-01T12:00:00Z`), {
                      month: 'long',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })}
                  </h2>
                  <ul className="divide-y divide-line">
                    {rows.map((row) => (
                      <li key={row.id} className="px-4 py-3.5 md:px-6">
                        <EventLine row={row} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </Card>
        );
      }}
    </QueryView>
  );
}
