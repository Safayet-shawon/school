'use client';

import { BarChart3, Download } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { disciplineService, type DisciplineReportQuery } from '@/api/services/discipline';
import type { AcademicReference, CaseState, DisciplineReport } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { pickText, useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere, useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '@/shared/academic-planning/date-steps';
import { useChange } from '@/shared/academic-planning/queries';
import { periodOf, type Span } from '@/shared/attendance/period';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { csvOf, saveTextFile } from '@/shared/records/csv';
import { ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import type { Lookup } from '@/shared/records/reference';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { useDisciplineReport } from './queries';
import { useDisciplineWords } from './use-words';

/** Counts of what was recorded. Classes stand in the order of their names, never as a ranking. */
export function DisciplineReportsPage() {
  const t = useTranslations('Discipline.reports');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <WithReference>
        {(reference, lookup) => <Reports reference={reference} lookup={lookup} />}
      </WithReference>
    </>
  );
}

type Filters = Partial<
  Record<'yearId' | 'campusId' | 'shiftId' | 'classId' | 'sectionId' | 'state' | 'level', string>
>;

function Reports({ reference, lookup }: { reference: AcademicReference; lookup: Lookup }) {
  const t = useTranslations('Discipline.reports');
  const words = useTranslations('Discipline');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const { level } = useDisciplineWords();
  const { weekStartsOn } = useWorkspace().institution;
  const [span, setSpan] = useState<Span | 'own'>('month');
  const [day, setDay] = useState(reference.today);
  const [own, setOwn] = useState(() => periodOf('month', reference.today, weekStartsOn));
  const [filters, setFilters] = useState<Filters>({});
  const range = span === 'own' ? own : periodOf(span, day, weekStartsOn);
  const { state, level: chosen, ...place } = filters;
  const asked: DisciplineReportQuery = {
    ...range,
    ...place,
    ...(state ? { state: state as CaseState } : {}),
    ...(chosen ? { level: Number(chosen) } : {}),
  };
  const query = useDisciplineReport(asked);
  const mayExport = useCanAnywhere()('discipline.export');
  return (
    <div className="grid grid-cols-1 gap-4">
      <Card aria-label={t('filters')}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 md:px-6">
          <Segmented
            label={t('span')}
            value={span}
            onValueChange={setSpan}
            options={[
              { value: 'week', label: t('week') },
              { value: 'month', label: t('month') },
              { value: 'own', label: t('own') },
            ]}
          />
          {span === 'own' ? null : (
            <DateSteps
              span={span}
              day={day}
              today={reference.today}
              weekStartsOn={weekStartsOn}
              onChange={setDay}
            />
          )}
          {mayExport ? <Export asked={asked} /> : null}
        </div>
        <ListToolbar
          filters={[
            ...(span === 'own'
              ? [
                  { key: 'from', label: words('from'), kind: 'day' as const },
                  { key: 'to', label: words('to'), kind: 'day' as const },
                ]
              : []),
            {
              key: 'shiftId',
              label: words('shift'),
              all: admin('allShifts'),
              options: lookup.options('shifts'),
            },
            {
              key: 'classId',
              label: words('class'),
              all: admin('allClasses'),
              options: lookup.options('classes'),
            },
            {
              key: 'sectionId',
              label: words('section'),
              all: words('allSections'),
              options: lookup.options('sections', {
                where: (item) =>
                  (!filters.classId || item.classId === filters.classId) &&
                  (!filters.shiftId || item.shiftId === filters.shiftId),
              }),
            },
            {
              key: 'level',
              label: words('levelLabel'),
              all: words('allLevels'),
              options: [1, 2, 3, 4].map((value) => ({
                value: String(value),
                label: level(value),
              })),
              later: true,
            },
            {
              key: 'state',
              label: admin('status'),
              all: admin('allStatuses'),
              options: (['open', 'resolved'] as const).map((value) => ({
                value,
                label: words(`caseState.${value}`),
              })),
              later: true,
            },
            {
              key: 'campusId',
              label: words('campus'),
              all: admin('allCampuses'),
              options: lookup.options('campuses'),
              later: true,
            },
            {
              key: 'yearId',
              label: admin('year'),
              all: admin('allYears'),
              options: reference.years.map(({ id }) => ({ value: id, label: lookup.name(id) })),
              later: true,
            },
          ]}
          values={span === 'own' ? { ...filters, ...own } : filters}
          onChange={(key, value) => {
            if (key === 'from' || key === 'to') {
              if (value) setOwn((now) => ({ ...now, [key]: value }));
              return;
            }
            setFilters((now) => ({
              ...now,
              [key]: value,
              // The chosen section may not belong to another class or shift.
              ...(key === 'classId' || key === 'shiftId' ? { sectionId: undefined } : {}),
            }));
          }}
          onClear={Object.values(filters).some(Boolean) ? () => setFilters({}) : undefined}
        />
      </Card>
      {range.from > range.to ? (
        <Alert live tone="warning" title={t('wrongRange')} />
      ) : (
        <QueryView
          query={query}
          loading={
            <Card>
              <SkeletonRows rows={6} label={common('loading')} />
            </Card>
          }
        >
          {(report) => (
            <div
              aria-busy={query.isPlaceholderData}
              className="grid grid-cols-1 gap-4 transition-opacity aria-busy:opacity-60"
            >
              <Report report={report} />
            </div>
          )}
        </QueryView>
      )}
    </div>
  );
}

function Export({ asked }: { asked: DisciplineReportQuery }) {
  const t = useTranslations('Discipline');
  const locale = useLocale();
  const refusal = useRefusal();
  const run = useChange(() =>
    disciplineService.export({
      from: asked.from,
      to: asked.to,
      state: asked.state ?? null,
      level: asked.level ?? null,
      yearId: asked.yearId ?? null,
      campusId: asked.campusId ?? null,
      shiftId: asked.shiftId ?? null,
      classId: asked.classId ?? null,
      sectionId: asked.sectionId ?? null,
    }),
  );
  return (
    <div className="ml-auto max-sm:w-full">
      <Button
        variant="secondary"
        className="max-sm:w-full"
        loading={run.isPending}
        onClick={() =>
          run.mutate(undefined, {
            onSuccess: ({ from, to, rows }) =>
              saveTextFile(
                `discipline-${from}-${to}.csv`,
                csvOf([
                  [
                    t('reference'),
                    t('student'),
                    t('studentNumber'),
                    t('section'),
                    t('subject'),
                    t('categoryLabel'),
                    t('occurredOn'),
                    t('levelLabel'),
                    t('statusLabel'),
                    t('reviewBy'),
                  ],
                  ...rows.map((row) => [
                    row.reference,
                    pickText(row.student.name, locale),
                    row.student.institutionalId,
                    pickText(row.section.name, locale),
                    row.subject ? pickText(row.subject.name, locale) : '',
                    t(`category.${row.category}`),
                    row.occurredOn,
                    row.level,
                    t(`caseStatus.${row.status}`),
                    row.reviewBy ?? '',
                  ]),
                ]),
              ),
          })
        }
      >
        <Download aria-hidden />
        {t('reports.download')}
      </Button>
      {run.error ? (
        <p role="alert" className="mt-1 text-label text-danger">
          {refusal(run.error)}
        </p>
      ) : null}
    </div>
  );
}

function Report({ report }: { report: DisciplineReport }) {
  const t = useTranslations('Discipline.reports');
  const words = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const { level } = useDisciplineWords();
  const { tasks, meetings, contacts, interventions } = report;
  const nothing =
    report.incidents +
      report.resolved +
      report.open +
      tasks.assigned +
      meetings.requested +
      contacts.sent +
      interventions.started ===
    0;
  if (nothing) {
    return (
      <Card>
        <StateMessage icon={BarChart3} title={t('empty')} description={t('emptyBody')} />
      </Card>
    );
  }
  const n = (value: number) => format.number(value);
  const percent = (value: number) =>
    format.number(value / 100, { style: 'percent', maximumFractionDigits: 0 });
  return (
    <>
      <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {(
          [
            ['incidents', n(report.incidents), t('incidentsHow')],
            ['open', n(report.open), t('openHow')],
            ['resolved', n(report.resolved), t('resolvedHow')],
            [
              'completion',
              report.completionPercent === null ? t('notYet') : percent(report.completionPercent),
              t('completionHow', { completed: tasks.completed, incomplete: tasks.incomplete }),
            ],
          ] as const
        ).map(([key, value, how]) => (
          <li key={key} className="rounded-card border border-line bg-surface p-4 shadow-card">
            <p className="text-label text-ink-secondary">{t(key)}</p>
            <p className="text-title font-semibold tabular-nums">{value}</p>
            <p className="text-caption text-ink-muted">{how}</p>
          </li>
        ))}
      </ul>
      <Card aria-labelledby="report-weeks">
        <CardHeader title={t('weeks')} titleId="report-weeks" />
        <div className="border-t border-line">
          <DataTable
            caption={t('weeks')}
            rows={report.weeks}
            getKey={(row) => row.from}
            columns={[
              {
                key: 'week',
                header: t('week'),
                role: 'lead',
                cell: (row) => dates.range(row.from, row.to),
              },
              {
                key: 'incidents',
                header: t('incidents'),
                align: 'end',
                cell: (row) => n(row.incidents),
              },
              {
                key: 'resolved',
                header: t('resolved'),
                align: 'end',
                cell: (row) => n(row.resolved),
              },
            ]}
          />
        </div>
      </Card>
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Figures title={t('tasks')} id="report-tasks">
          <Facts
            items={(['assigned', 'completed', 'incomplete', 'pending', 'cancelled'] as const).map(
              (key) => [t(`task.${key}`), n(tasks[key])] as const,
            )}
          />
        </Figures>
        <Figures title={t('escalations')} id="report-levels">
          {report.escalations.some(({ count }) => count > 0) ? (
            <Facts items={report.escalations.map((row) => [level(row.level), n(row.count)])} />
          ) : (
            <p className="py-2 text-ink-secondary">{t('noEscalations')}</p>
          )}
        </Figures>
        <Figures title={t('meetings')} id="report-meetings">
          <Facts
            items={(['requested', 'completed', 'notAttended', 'cancelled'] as const).map(
              (key) => [t(`meeting.${key}`), n(meetings[key])] as const,
            )}
          />
        </Figures>
        <Figures title={t('contacts')} id="report-contacts" note={words('silence')}>
          <Facts
            items={(['sent', 'acknowledged', 'waiting', 'noAnswer'] as const).map(
              (key) => [t(`contact.${key}`), n(contacts[key])] as const,
            )}
          />
        </Figures>
        <Figures title={t('interventions')} id="report-support">
          <Facts
            items={(
              ['started', 'ongoing', 'improved', 'partlyImproved', 'notImproved'] as const
            ).map((key) => [t(`support.${key}`), n(interventions[key])] as const)}
          />
        </Figures>
        <Figures title={t('categories')} id="report-categories">
          {report.categories.length > 0 ? (
            <Facts
              items={report.categories.map((row) => [
                words(`category.${row.category}`),
                n(row.count),
              ])}
            />
          ) : (
            <p className="py-2 text-ink-secondary">{t('noIncidents')}</p>
          )}
        </Figures>
      </div>
      {report.sections.length > 0 ? (
        <Card aria-labelledby="report-sections">
          <CardHeader
            title={t('sections')}
            titleId="report-sections"
            description={t('sectionsAbout')}
          />
          <div className="border-t border-line">
            <DataTable
              caption={t('sections')}
              rows={report.sections}
              getKey={(row) => row.section.id}
              columns={[
                {
                  key: 'section',
                  header: words('section'),
                  role: 'lead',
                  cell: (row) => localized(row.section.name),
                },
                ...(['incidents', 'open', 'resolved'] as const).map((key) => ({
                  key,
                  header: t(key),
                  align: 'end' as const,
                  cell: (row: DisciplineReport['sections'][number]) => n(row[key]),
                })),
              ]}
            />
          </div>
        </Card>
      ) : null}
    </>
  );
}

function Figures({
  title,
  id,
  note,
  children,
}: {
  title: string;
  id: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <Card aria-labelledby={id}>
      <CardHeader title={title} titleId={id} />
      <div className="border-t border-line px-4 py-2 md:px-6">
        {children}
        {note ? <p className="pt-1 pb-2 text-caption text-ink-muted">{note}</p> : null}
      </div>
    </Card>
  );
}
