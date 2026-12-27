'use client';

import { CalendarOff, Download } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { DailyAttendance } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { pickText, useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere, useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '@/shared/academic-planning/date-steps';
import { useDailyAttendance } from '@/shared/attendance/queries';
import { RegisterBadge } from '@/shared/attendance/status';
import { TallyCounts, TallyFigure, usePercent } from '@/shared/attendance/tally';
import { useTallyColumns } from '@/shared/attendance/use-tally-columns';
import { csvOf, saveTextFile } from '@/shared/records/csv';
import { QueryView } from '@/shared/shell/query-view';

/** One day, section by section, with the registers that are still missing in plain sight. */
export function DayTab({ today }: { today: string }) {
  const t = useTranslations('Teaching.office');
  const common = useTranslations('Common');
  const { weekStartsOn } = useWorkspace().institution;
  const [day, setDay] = useState(today);
  const query = useDailyAttendance(day);
  return (
    <div className="grid grid-cols-1 gap-4">
      <Card aria-label={t('chooseDay')} className="px-4 py-3.5 md:px-6">
        <DateSteps
          span="day"
          day={day}
          today={today}
          weekStartsOn={weekStartsOn}
          onChange={setDay}
        />
      </Card>
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(daily) => (
          <div
            aria-busy={query.isPlaceholderData}
            className="grid grid-cols-1 gap-4 transition-opacity aria-busy:opacity-60"
          >
            <Day daily={daily} />
          </div>
        )}
      </QueryView>
    </div>
  );
}

type SectionDay = DailyAttendance['sections'][number];

function Day({ daily }: { daily: DailyAttendance }) {
  const t = useTranslations('Teaching.office');
  const reports = useTranslations('Teaching.reports');
  const status = useTranslations('Teaching.status');
  const localized = useLocalized();
  const locale = useLocale();
  const format = useFormat();
  const percent = usePercent();
  const counts = useTallyColumns<SectionDay>((row) => row.tally);
  const mayExport = useCanAnywhere()('attendance.export');
  const { tally, sections } = daily;
  const notices = daily.events.map((event) => (
    <Alert key={event.id} tone="info" title={localized(event.title)} />
  ));
  if (!daily.open || !sections.some((row) => row.official)) {
    return (
      <>
        {notices}
        <Card>
          <StateMessage icon={CalendarOff} title={t('closed')} description={t('closedBody')} />
        </Card>
      </>
    );
  }
  // Their routine is not published or has no lesson that day, so no register is expected.
  const without = sections.filter((row) => !row.official);
  const download = () =>
    saveTextFile(
      `attendance-${daily.date}.csv`,
      csvOf([
        [
          t('section'),
          t('students'),
          t('register'),
          status('present'),
          status('absent'),
          status('late'),
          status('excused'),
          reports('counted'),
          reports('attended'),
          `${reports('percent')} %`,
        ],
        ...sections.map((row) => [
          pickText(row.section.name, locale),
          row.students,
          t(row.tally ? 'submitted' : row.official ? 'notSubmitted' : 'noRegister'),
          ...(row.tally
            ? [
                row.tally.present,
                row.tally.absent,
                row.tally.late,
                row.tally.excused,
                row.tally.counted,
                row.tally.attended,
                row.tally.percent ?? '',
              ]
            : ['', '', '', '', '', '', '']),
        ]),
      ]),
    );
  return (
    <>
      {notices}
      <Card aria-labelledby="day-overall">
        <CardHeader
          title={t('overall')}
          titleId="day-overall"
          description={t('submittedOf', { submitted: daily.submitted, expected: daily.expected })}
          action={
            mayExport ? (
              <Button variant="secondary" onClick={download}>
                <Download aria-hidden />
                {reports('download')}
              </Button>
            ) : null
          }
        />
        <div className="grid gap-5 border-t border-line px-4 py-4 md:grid-cols-[16rem_minmax(0,1fr)] md:px-6">
          <div>
            <p className="text-label text-ink-secondary">{reports('percent')}</p>
            {tally && tally.percent !== null ? (
              <>
                <p className="text-figure font-semibold tabular-nums">{percent(tally.percent)}</p>
                <p className="text-label text-ink-secondary">
                  {t('of', { attended: tally.attended, counted: tally.counted })}
                </p>
                <p className="text-label text-ink-secondary">
                  {t('target', { target: percent(daily.targetPercent) })}
                </p>
              </>
            ) : (
              <p className="mt-1 text-ink-secondary">{t('nothingYet')}</p>
            )}
          </div>
          {tally ? <TallyCounts tally={tally} /> : null}
        </div>
        <p className="border-t border-line px-4 py-3 text-caption text-ink-secondary md:px-6">
          {t('rule')}
        </p>
      </Card>
      <Card aria-labelledby="day-sections" className="overflow-hidden">
        <CardHeader title={t('sections')} titleId="day-sections" />
        <DataTable
          caption={t('sections')}
          rows={sections.filter((row) => row.official)}
          getKey={(row) => row.section.id}
          columns={[
            {
              key: 'section',
              header: t('section'),
              role: 'lead',
              cell: (row) =>
                row.official ? (
                  <>
                    <Link
                      href={`/admin/attendance/${row.official.id}`}
                      className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-8"
                    >
                      {localized(row.section.name)}
                    </Link>
                    {/* Eight columns do not fit a tablet, so there the state stands below the name. */}
                    <span className="hidden pt-1 md:max-xl:block">
                      <RegisterBadge register={row.official} />
                    </span>
                  </>
                ) : null,
            },
            {
              key: 'register',
              header: t('register'),
              className: 'md:max-xl:hidden',
              cell: (row) => (row.official ? <RegisterBadge register={row.official} /> : null),
            },
            {
              key: 'students',
              header: t('students'),
              align: 'end',
              cell: (row) => format.number(row.students),
            },
            ...counts,
            {
              key: 'percent',
              header: reports('percent'),
              align: 'end',
              cell: (row) => (row.tally ? <TallyFigure tally={row.tally} basis="students" /> : '–'),
            },
          ]}
        />
        {without.length > 0 ? (
          <p className="border-t border-line px-4 py-3 text-label text-ink-secondary md:px-6">
            {t('without', { count: without.length })}{' '}
            {without.map((row) => localized(row.section.name)).join('; ')}
          </p>
        ) : null}
      </Card>
    </>
  );
}
