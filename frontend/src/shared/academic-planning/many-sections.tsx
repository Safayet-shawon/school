'use client';

import { useTranslations } from 'next-intl';
import type { Schedule, ScheduleDay } from '@/api/types';
import { Disclosure } from '@/design-system/components/collapsible';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { LessonCard } from './lesson-card';
import { bySection, scheduleRows } from './schedule-rows';
import { DayList } from './week-view';

interface ManyProps {
  caption: string;
  shiftName: (id: string) => string;
  onSection: (sectionId: string) => void;
}

/** One day of many sections: sections down, periods across, one table for each shift. */
export function SectionsDay({
  day,
  caption,
  shiftName,
  onSection,
}: ManyProps & { day: ScheduleDay }) {
  const t = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const sections = bySection([day]);
  const shifts = [...new Set(sections.map((item) => item.shiftId))];
  return (
    <>
      {shifts.map((shiftId) => {
        const own = sections.filter((item) => item.shiftId === shiftId);
        const lessons = day.lessons.filter((lesson) => lesson.shiftId === shiftId);
        const rows = scheduleRows([{ ...day, lessons, pauses: [] }]);
        const name = shiftName(shiftId);
        return (
          <section key={shiftId} className="@container border-b border-line last:border-b-0">
            <h3 className="px-4 pt-4 pb-2 font-semibold md:px-6">{name}</h3>
            <div
              tabIndex={0}
              role="region"
              aria-label={`${caption}, ${name}`}
              className="overflow-x-auto @max-5xl:hidden print:block"
            >
              <table className="w-full min-w-5xl table-fixed border-collapse">
                <caption className="sr-only">{`${caption}, ${name}`}</caption>
                <thead>
                  <tr className="border-y border-line bg-canvas">
                    <th
                      scope="col"
                      className="sticky left-0 z-10 w-36 bg-canvas py-2 pr-2 pl-6 text-left text-caption font-semibold text-ink-secondary"
                    >
                      {t('section')}
                    </th>
                    {rows.map((row) =>
                      row.kind === 'lesson' ? (
                        <th
                          key={row.key}
                          scope="col"
                          className="px-1.5 py-2 text-left text-label font-semibold"
                        >
                          {localized(row.period.name)}
                          <span className="block text-caption font-medium text-ink-muted tabular-nums">
                            {dates.hours(row.startsAt, row.endsAt)}
                          </span>
                        </th>
                      ) : null,
                    )}
                  </tr>
                </thead>
                <tbody>
                  {own.map(({ section }) => (
                    <tr key={section.id} className="border-b border-line align-top last:border-b-0">
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-surface py-2 pr-2 pl-6 text-left"
                      >
                        <button
                          type="button"
                          onClick={() => onSection(section.id)}
                          aria-label={t('openWeek', { name: localized(section.name) })}
                          className="min-h-8 text-left text-label font-semibold text-primary hover:underline"
                        >
                          {localized(section.name)}
                        </button>
                      </th>
                      {rows.map((row) =>
                        row.kind === 'lesson' ? (
                          <td key={row.key} className="h-px p-1">
                            <div className="grid h-full gap-1">
                              {(row.cells.get(day.date) ?? [])
                                .filter((lesson) => lesson.section.id === section.id)
                                .map((lesson) => (
                                  <LessonCard
                                    key={lesson.id}
                                    lesson={lesson}
                                    known={['section']}
                                    time={lesson.startsAt !== row.startsAt}
                                  />
                                ))}
                            </div>
                          </td>
                        ) : null,
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* As many periods as a school has need a wide screen. Everywhere else it is a list. */}
            <ul className="divide-y divide-line border-t border-line @5xl:hidden print:hidden">
              {own.map(({ section, cells }) => (
                <li key={section.id}>
                  <Disclosure
                    triggerClassName="px-4 py-3 md:px-6"
                    title={
                      <span>
                        {localized(section.name)}
                        <span className="block text-caption font-medium text-ink-muted">
                          <Count day={cells.get(day.date) ?? []} />
                        </span>
                      </span>
                    }
                  >
                    <DayList
                      day={{ ...day, events: [], lessons: cells.get(day.date) ?? [] }}
                      known={['section']}
                    />
                  </Disclosure>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function Count({ day }: { day: readonly { cover: unknown; state: string }[] }) {
  const t = useTranslations('Planning.schedule');
  const covers = day.filter((lesson) => lesson.cover).length;
  const planned = day.filter((lesson) => lesson.state === 'planned').length;
  return (
    <>
      {t('lessons', { count: planned })}
      {covers > 0 ? ` · ${t('covers', { count: covers })}` : ''}
    </>
  );
}

/** A week of many sections: how full each day is. A press opens the section itself. */
export function SectionsWeek({
  schedule,
  caption,
  shiftName,
  onSection,
}: ManyProps & { schedule: Schedule }) {
  const t = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const format = useFormat();
  const days = schedule.days.filter((day) => day.open || day.lessons.length > 0);
  return (
    <table className="w-full border-collapse">
      <caption className="sr-only">{caption}</caption>
      <thead className="max-md:sr-only">
        <tr className="border-b border-line">
          <th
            scope="col"
            className="px-4 py-2.5 text-left text-caption font-semibold text-ink-secondary md:pl-6"
          >
            {t('section')}
          </th>
          {days.map((day) => (
            <th
              key={day.date}
              scope="col"
              className="px-2 py-2.5 text-left text-caption font-semibold text-ink-secondary"
            >
              {format.dateTime(new Date(`${day.date}T12:00:00Z`), {
                weekday: 'short',
                day: 'numeric',
                timeZone: 'UTC',
              })}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {bySection(days).map(({ section, shiftId, cells }) => (
          <tr
            key={section.id}
            className="border-b border-line last:border-b-0 hover:bg-canvas max-md:block max-md:px-4 max-md:py-3"
          >
            <th scope="row" className="py-2 text-left max-md:block md:pl-6">
              <button
                type="button"
                onClick={() => onSection(section.id)}
                aria-label={t('openWeek', { name: localized(section.name) })}
                className="min-h-11 text-left font-semibold text-primary hover:underline md:min-h-8"
              >
                {localized(section.name)}
              </button>
              <span className="block text-caption font-normal text-ink-muted">
                {shiftName(shiftId)}
              </span>
            </th>
            {days.map((day) => (
              <td
                key={day.date}
                className="px-2 py-2 text-label max-md:flex max-md:justify-between max-md:px-0 max-md:py-0.5"
              >
                <span aria-hidden className="text-ink-muted md:hidden">
                  {format.dateTime(new Date(`${day.date}T12:00:00Z`), {
                    weekday: 'long',
                    timeZone: 'UTC',
                  })}
                </span>
                <span>
                  <Count day={cells.get(day.date) ?? []} />
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
