'use client';

import { CalendarPlus, Send, Table2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { AcademicReference, TimetableState, TimetableSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { DataTable } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere } from '@/platform/workspace-context';
import { useSchedulingSettings, useTimetables } from '@/shared/academic-planning/queries';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import type { Lookup } from '@/shared/records/reference';
import { StatusBadge } from '@/shared/records/status-badge';
import { useUrlList } from '@/shared/records/use-url-list';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { timetableKeys, timetablesView } from './first-view';
import { usePlaceFilters } from './use-place-filters';

const NewTimetable = whenOpened(() =>
  import('./new-timetable').then((module) => module.NewTimetable),
);
const PublishDialog = whenOpened(() =>
  import('./builder/publish-dialog').then((module) => module.PublishDialog),
);

const states = [
  'draft',
  'reviewed',
  'running',
  'upcoming',
  'past',
  'withdrawn',
] as const satisfies readonly TimetableState[];

export function TimetablesPage() {
  return (
    <WithReference>
      {(reference, lookup) => <Timetables reference={reference} lookup={lookup} />}
    </WithReference>
  );
}

function Timetables({ reference, lookup }: { reference: AcademicReference; lookup: Lookup }) {
  const t = useTranslations('Planning.timetables');
  const words = useTranslations('Admin');
  const builder = useTranslations('Planning.builder');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const may = useCanAnywhere();
  const asked = useSearchParams().get('new');
  const list = useUrlList(timetableKeys);
  const filters = usePlaceFilters(reference, lookup);
  const values = { ...list.values, yearId: list.values.yearId ?? reference.activeYearId ?? '' };
  const page = String(list.query.page);
  const query = useTimetables(timetablesView({ ...list.values, page }, reference.activeYearId));
  const settings = useSchedulingSettings();
  const [creating, setCreating] = useState(asked !== null);
  const [chosen, setChosen] = useState<ReadonlyMap<string, TimetableSummary>>(new Map());
  const [publishing, setPublishing] = useState(false);

  // The status under which a version may be published depends on the school's own rule.
  const ready = (row: TimetableSummary) =>
    row.blocking === 0 &&
    (row.status === 'reviewed' ||
      (row.status === 'draft' && settings.data?.requireReview === false));
  const choose = may('timetables.publish') && Boolean(query.data?.items.some(ready));
  const items = [...chosen.values()];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        action={
          <Button onClick={() => setCreating(true)} className="max-sm:w-full">
            <CalendarPlus aria-hidden />
            {t('new')}
          </Button>
        }
      />
      <Card aria-label={t('title')}>
        <ListToolbar
          filters={[
            ...filters(values, timetableKeys),
            {
              key: 'state',
              label: words('common.status'),
              all: words('common.allStatuses'),
              options: states.map((value) => ({ value, label: words(`status.${value}`) })),
            },
          ]}
          values={values}
          onChange={list.setValue}
          onClear={list.filtered && query.data?.items.length ? list.clear : undefined}
        />
        {items.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-line bg-primary-soft px-4 py-3 md:px-6">
            <p className="font-medium" aria-live="polite">
              {t('chosen', { count: items.length })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => setChosen(new Map())}>
                {t('chooseNone')}
              </Button>
              <Button onClick={() => setPublishing(true)}>
                <Send aria-hidden />
                {t('publishChosen')}
              </Button>
            </div>
          </div>
        ) : null}
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={Table2}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div
                aria-busy={query.isPlaceholderData}
                className="transition-opacity aria-busy:opacity-60"
              >
                <DataTable
                  caption={t('title')}
                  rows={data.items}
                  getKey={(row) => row.id}
                  columns={[
                    {
                      key: 'section',
                      header: t('section'),
                      role: 'lead',
                      cell: (row) => (
                        <>
                          <Link
                            href={`/admin/timetables/${row.id}`}
                            className="font-semibold text-primary underline-offset-4 hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center"
                          >
                            {localized(row.section.name)}
                          </Link>
                          <span className="block text-caption text-ink-muted">
                            {t('version', { number: format.number(row.revision) })} ·{' '}
                            {lookup.name(row.shiftId)}
                          </span>
                        </>
                      ),
                    },
                    {
                      key: 'status',
                      header: words('common.status'),
                      cell: (row) => <StatusBadge status={row.state} />,
                    },
                    {
                      key: 'dates',
                      header: t('dates'),
                      cell: (row) =>
                        !row.effectiveFrom
                          ? builder('notPublished')
                          : row.effectiveTo
                            ? dates.range(row.effectiveFrom, row.effectiveTo)
                            : builder('since', { date: dates.date(row.effectiveFrom) }),
                    },
                    {
                      key: 'lessons',
                      header: t('lessons'),
                      align: 'end',
                      cell: (row) => format.number(row.lessons),
                    },
                    {
                      key: 'check',
                      header: t('check'),
                      cell: (row) =>
                        row.state === 'past' || row.state === 'withdrawn' ? (
                          <span className="text-ink-muted">{t('history')}</span>
                        ) : (
                          <Badge tone={row.blocking > 0 ? 'danger' : 'success'}>
                            {builder('blockingCount', { count: row.blocking })}
                          </Badge>
                        ),
                    },
                    ...(choose
                      ? [
                          {
                            key: 'choose',
                            header: t('publish'),
                            role: 'action' as const,
                            cell: (row: TimetableSummary) =>
                              ready(row) ? (
                                <Checkbox
                                  className="py-0"
                                  label={t('choose')}
                                  aria-label={t('chooseNamed', {
                                    name: localized(row.section.name),
                                  })}
                                  checked={chosen.has(row.id)}
                                  onCheckedChange={(checked) =>
                                    setChosen((now) => {
                                      const next = new Map(now);
                                      if (checked === true) next.set(row.id, row);
                                      else next.delete(row.id);
                                      return next;
                                    })
                                  }
                                />
                              ) : null,
                          },
                        ]
                      : []),
                  ]}
                />
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
      <NewTimetable
        open={creating}
        onOpenChange={setCreating}
        reference={reference}
        sectionId={asked ?? undefined}
      />
      <PublishDialog
        open={publishing}
        onClose={() => setPublishing(false)}
        items={items}
        today={reference.today}
        onPublished={() => setChosen(new Map())}
      />
    </>
  );
}
