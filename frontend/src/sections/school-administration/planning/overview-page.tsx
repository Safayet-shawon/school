'use client';

import {
  ArrowRight,
  CalendarDays,
  CircleCheck,
  OctagonAlert,
  Table2,
  UserRoundX,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { AcademicOverview, AcademicReference } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere } from '@/platform/workspace-context';
import { useAcademicOverview } from '@/shared/academic-planning/queries';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { isOpenYear, type Lookup } from '@/shared/records/reference';
import { StatusBadge } from '@/shared/records/status-badge';
import { useUrlList } from '@/shared/records/use-url-list';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { overviewKeys, overviewView } from './first-view';
import { usePlaceFilters } from './use-place-filters';

/** Where the teaching of the school stands, and the one thing to do next. */
export function AcademicsPage() {
  const t = useTranslations('Planning.overview');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <WithReference>
        {(reference, lookup) => <Overview reference={reference} lookup={lookup} />}
      </WithReference>
    </>
  );
}

function Overview({ reference, lookup }: { reference: AcademicReference; lookup: Lookup }) {
  const t = useTranslations('Planning.overview');
  const common = useTranslations('Common');
  const list = useUrlList(overviewKeys);
  const filters = usePlaceFilters(reference, lookup);
  const query = useAcademicOverview(overviewView(list.values, reference.activeYearId));
  const values = { ...list.values, yearId: list.values.yearId ?? reference.activeYearId ?? '' };
  const year = reference.years.find((item) => item.id === values.yearId);
  const open = Boolean(year && isOpenYear(year));
  return (
    <div className="grid grid-cols-1 gap-4">
      <Card aria-label={t('filters')}>
        <ListToolbar
          filters={filters(values)}
          values={values}
          onChange={(key, value) => {
            list.setValue(key, value);
            // A section or term chosen before may not exist in the new year.
            if (key === 'yearId') {
              list.setValue('termId', undefined);
              list.setValue('sectionId', undefined);
            }
          }}
          onClear={list.filtered ? list.clear : undefined}
        />
      </Card>
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(overview) => (
          <div
            aria-busy={query.isPlaceholderData}
            className="grid grid-cols-1 gap-4 transition-opacity aria-busy:opacity-60"
          >
            <NextStep overview={overview} open={open} />
            <Counts counts={overview.counts} />
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
              <Sections
                overview={overview}
                open={open}
                lookup={lookup}
                filtered={list.filtered}
                onClear={list.clear}
              />
              <div className="grid grid-cols-1 gap-4 md:max-xl:grid-cols-2">
                <Attention overview={overview} />
                <MissingTeachers overview={overview} />
                <Events overview={overview} />
              </div>
            </div>
          </div>
        )}
      </QueryView>
    </div>
  );
}

/** The first thing that still stands between the school and a finished plan. */
function useNextStep(overview: AcademicOverview, open: boolean) {
  const t = useTranslations('Planning.overview');
  const localized = useLocalized();
  const may = useCanAnywhere();
  const { counts, attention, missingTeachers, sections } = overview;
  const build = open && may('timetables.manage');
  const steps = [
    {
      when: build && missingTeachers.length > 0 && may('academics.manage'),
      title: t('stepTeachers', { count: missingTeachers.length }),
      body: t('stepTeachersBody'),
      action: t('stepTeachersAction'),
      href: '/admin/subjects?tab=mappings',
    },
    {
      when: build && attention.length > 0,
      title: t('stepConflicts', { count: attention.length }),
      body: t('stepConflictsBody'),
      action: t('openNamed', {
        name: attention[0] ? localized(attention[0].section.name) : '',
      }),
      href: `/admin/timetables/${attention[0]?.id}`,
    },
    {
      when: build && sections.some((item) => item.draft),
      title: t('stepDrafts', { count: counts.drafts }),
      body: t('stepDraftsBody'),
      action: t('stepDraftsAction'),
      href: '/admin/timetables',
    },
    {
      when: build && counts.withoutRoutine > 0,
      title: t('stepRoutines', { count: counts.withoutRoutine }),
      body: t('stepRoutinesBody'),
      action: t('createRoutine'),
      href: `/admin/timetables?new=${sections.find((item) => !item.routine && !item.draft)?.section.id}`,
    },
    {
      when: open && counts.syllabusesApproved < counts.syllabuses && may('curriculum.manage'),
      title: t('stepSyllabus', { count: counts.syllabuses - counts.syllabusesApproved }),
      body: t('stepSyllabusBody'),
      action: t('stepSyllabusAction'),
      href: '/admin/syllabus',
    },
  ];
  return steps.find((step) => step.when);
}

function NextStep({ overview, open }: { overview: AcademicOverview; open: boolean }) {
  const t = useTranslations('Planning.overview');
  const may = useCanAnywhere();
  const step = useNextStep(overview, open);
  if (overview.sections.length === 0) return null;
  return (
    <section
      aria-labelledby="next-step"
      className="meridian-field on-signature flex flex-wrap items-center justify-between gap-5 rounded-card px-5 py-5 text-white [--sun-x:90%] [--sun-y:-30%] md:px-6"
    >
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="next-step" className="text-title font-semibold break-words">
          {step ? step.title : t(open ? 'stepNone' : 'stepClosed')}
        </h2>
        <p className="max-w-2xl text-signature-ink">
          {step ? step.body : t(open ? 'stepNoneBody' : 'stepClosedBody')}
        </p>
      </div>
      {step || may('timetables.view') ? (
        <Button asChild variant="inverse" className="max-sm:w-full">
          <Link href={step?.href ?? '/admin/routines'}>
            {step?.action ?? t('viewRoutines')}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      ) : null}
    </section>
  );
}

function Counts({ counts }: { counts: AcademicOverview['counts'] }) {
  const t = useTranslations('Planning.overview');
  const format = useFormat();
  const facts = [
    [t('countRoutines'), counts.published, counts.sections, t('countRoutinesNote')],
    [t('countDrafts'), counts.drafts, null, t('countDraftsNote')],
    [
      t('countTeachers'),
      counts.courses - counts.coursesWithoutTeacher,
      counts.courses,
      t('countTeachersNote'),
    ],
    [t('countSyllabuses'), counts.syllabusesApproved, counts.syllabuses, t('countSyllabusesNote')],
  ] as const;
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line shadow-card xl:grid-cols-4">
      {facts.map(([label, value, total, note]) => (
        <div key={label} className="flex flex-col bg-surface px-4 py-3 md:px-6 md:py-5">
          <dt className="text-label text-ink-secondary">{label}</dt>
          <dd className="text-title font-semibold tabular-nums">
            {format.number(value)}
            {total === null ? null : (
              <span className="text-heading font-medium text-ink-muted">
                {' '}
                {t('of', { total: format.number(total) })}
              </span>
            )}
          </dd>
          <dd className="text-caption text-ink-muted">{note}</dd>
        </div>
      ))}
    </dl>
  );
}

type Row = AcademicOverview['sections'][number];

function Sections({
  overview,
  open,
  lookup,
  filtered,
  onClear,
}: {
  overview: AcademicOverview;
  open: boolean;
  lookup: Lookup;
  filtered: boolean;
  onClear: () => void;
}) {
  const t = useTranslations('Planning.overview');
  const localized = useLocalized();
  const format = useFormat();
  const may = useCanAnywhere();
  const build = may('timetables.manage');
  const action = (row: Row) => {
    if (build && row.draft) {
      return { href: `/admin/timetables/${row.draft.id}`, label: t('openDraft') };
    }
    if (build && open && !row.routine) {
      return { href: `/admin/timetables?new=${row.section.id}`, label: t('createRoutine') };
    }
    if (row.routine) {
      return { href: `/admin/routines?sectionId=${row.section.id}`, label: t('viewRoutine') };
    }
    return null;
  };
  return (
    <Card aria-labelledby="overview-sections" className="min-w-0 overflow-hidden">
      <CardHeader
        title={t('sections')}
        titleId="overview-sections"
        description={t('sectionsHint')}
      />
      {overview.sections.length === 0 ? (
        <EmptyList
          filtered={filtered}
          onClear={onClear}
          icon={Table2}
          title={t('empty')}
          description={t('emptyBody')}
        />
      ) : (
        <DataTable
          caption={t('sections')}
          rows={overview.sections}
          long
          getKey={(row) => row.section.id}
          columns={[
            {
              key: 'section',
              header: t('section'),
              role: 'lead',
              cell: (row) => (
                <>
                  <span className="block font-semibold">{localized(row.section.name)}</span>
                  <span className="block text-caption text-ink-muted">
                    {[
                      lookup.name(row.shiftId),
                      row.students === null ? null : t('students', { count: row.students }),
                      row.room ? localized(row.room) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </>
              ),
            },
            {
              key: 'subjects',
              header: t('subjects'),
              cell: (row) => (
                <>
                  {format.number(row.courses)}
                  {row.withoutTeacher > 0 ? (
                    <span className="block text-caption font-medium text-warning">
                      {t('withoutTeacher', { count: row.withoutTeacher })}
                    </span>
                  ) : null}
                </>
              ),
            },
            {
              key: 'routine',
              header: t('routine'),
              cell: (row) => (
                <span className="flex flex-wrap gap-1.5">
                  {row.routine ? <StatusBadge status={row.routine.state} /> : null}
                  {row.draft ? <StatusBadge status={row.draft.state} /> : null}
                  {!row.routine && !row.draft ? (
                    <span className="text-ink-muted">{t('noRoutine')}</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'syllabus',
              header: t('syllabus'),
              cell: (row) =>
                t('approvedOf', {
                  approved: format.number(row.syllabusesApproved),
                  total: format.number(row.syllabuses),
                }),
            },
            {
              key: 'action',
              header: t('action'),
              role: 'action',
              align: 'end',
              cell: (row) => {
                const next = action(row);
                return next ? (
                  <Button asChild variant="secondary" size="sm" className="max-md:w-full">
                    <Link href={next.href}>
                      {next.label}
                      <span className="sr-only">: {localized(row.section.name)}</span>
                    </Link>
                  </Button>
                ) : null;
              },
            },
          ]}
        />
      )}
    </Card>
  );
}

function SideCard({
  id,
  icon: Icon,
  tone,
  title,
  empty,
  children,
}: {
  id: string;
  icon: typeof Table2;
  tone: string;
  title: string;
  /** Shown in place of the list when there is nothing to list. */
  empty: string | null;
  children: ReactNode;
}) {
  return (
    <Card aria-labelledby={id} className="overflow-hidden">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Icon className={cn('size-5 shrink-0', tone)} aria-hidden />
            {title}
          </span>
        }
        titleId={id}
        className="md:px-5"
      />
      {empty ? (
        <p className="flex items-start gap-2 px-4 pb-4 text-label text-ink-secondary md:px-5">
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          {empty}
        </p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">{children}</ul>
      )}
    </Card>
  );
}

const line = 'flex min-h-12 flex-wrap items-center justify-between gap-x-3 px-4 py-2.5 md:px-5';

function Attention({ overview }: { overview: AcademicOverview }) {
  const t = useTranslations('Planning.overview');
  const builder = useTranslations('Planning.builder');
  const localized = useLocalized();
  return (
    <SideCard
      id="overview-attention"
      icon={OctagonAlert}
      tone={overview.attention.length > 0 ? 'text-danger' : 'text-ink-muted'}
      title={t('attention')}
      empty={overview.attention.length > 0 ? null : t('attentionNone')}
    >
      {overview.attention.map((item) => (
        <li key={item.id}>
          <Link href={`/admin/timetables/${item.id}`} className={cn(line, 'hover:bg-canvas')}>
            <span className="font-semibold">{localized(item.section.name)}</span>
            <span className="text-label font-medium text-danger">
              {builder('blockingCount', { count: item.blocking })}
            </span>
          </Link>
        </li>
      ))}
    </SideCard>
  );
}

function MissingTeachers({ overview }: { overview: AcademicOverview }) {
  const t = useTranslations('Planning.overview');
  const localized = useLocalized();
  const { missingTeachers } = overview;
  const shown = missingTeachers.slice(0, 6);
  return (
    <SideCard
      id="overview-teachers"
      icon={UserRoundX}
      tone={missingTeachers.length > 0 ? 'text-warning' : 'text-ink-muted'}
      title={t('missingTeachers')}
      empty={missingTeachers.length > 0 ? null : t('missingTeachersNone')}
    >
      {shown.map((item) => (
        <li key={`${item.mappingId} ${item.section.id}`} className={line}>
          <span className="font-semibold">{localized(item.subject.name)}</span>
          <span className="text-label text-ink-secondary">{localized(item.section.name)}</span>
        </li>
      ))}
      {missingTeachers.length > shown.length ? (
        <li className={cn(line, 'text-label text-ink-muted')}>
          {t('andMore', { count: missingTeachers.length - shown.length })}
        </li>
      ) : null}
    </SideCard>
  );
}

function Events({ overview }: { overview: AcademicOverview }) {
  const t = useTranslations('Planning.overview');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <SideCard
      id="overview-events"
      icon={CalendarDays}
      tone="text-primary"
      title={t('events')}
      empty={overview.events.length > 0 ? null : t('eventsNone')}
    >
      {overview.events.map((event) => (
        <li key={event.id} className={line}>
          <span className="font-semibold">{localized(event.title)}</span>
          <span className="text-label text-ink-secondary">
            {event.endsOn === event.startsOn
              ? dates.date(event.startsOn)
              : dates.range(event.startsOn, event.endsOn)}
          </span>
        </li>
      ))}
    </SideCard>
  );
}
