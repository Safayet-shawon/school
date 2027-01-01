'use client';

import { Download, Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { leadershipService as service } from '@/api/services/leadership';
import type { LeadershipArea, LeadershipReport, LeadershipTable } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design-system/components/tabs';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { Figures } from '@/shared/finance/parts';
import { useDates } from '@/shared/forms/use-dates';
import { csvOf, saveTextFile } from '@/shared/records/csv';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard, MetricFigure, useAmount } from './parts';
import { PeriodBar } from './period-bar';
import { useReport } from './queries';
import { TrendChart } from './trend-chart';
import { useWorkPage } from './use-page-of';
import { areaFrom, isCountable, periodFrom, reportKeys } from './views';

/** One area at a time, with the same period for all of them. */
export function AnalyticsPage({ areas }: { areas: readonly LeadershipArea[] }) {
  const t = useTranslations('Leadership');
  const list = useUrlList(reportKeys);
  const asked = periodFrom(list.values);
  const wanted = areaFrom(list.values);
  const area = wanted && areas.includes(wanted) ? wanted : areas[0]!;
  const countable = isCountable(asked);
  const query = useReport(area, asked, countable);
  // While another area is loading, the old one would stand under the wrong name.
  const report = query.data?.area === area ? query.data : undefined;
  return (
    <>
      <PageHeader
        title={t('analytics.title')}
        description={t('analytics.about')}
        action={
          report ? (
            <div className="flex flex-wrap gap-2 max-sm:w-full print:hidden">
              {report.mayExport ? <ExportButton report={report} /> : null}
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer aria-hidden />
                {t('common.print')}
              </Button>
            </div>
          ) : undefined
        }
      />
      <Tabs
        value={area}
        onValueChange={(next) => {
          list.setValue('area', next);
          // Not every area is counted by section.
          list.setValue('sectionId', undefined);
        }}
      >
        <TabsList aria-label={t('analytics.areas')} className="mb-4 print:hidden">
          {areas.map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(`domains.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={area}>
          <PeriodBar query={asked} onChange={list.setValue} shown={report} />
          {!countable ? null : query.data && !report ? (
            <LoadingCard />
          ) : (
            <QueryView query={query} loading={<LoadingCard />}>
              {(data) => (
                <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                  <Report report={data} />
                </div>
              )}
            </QueryView>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

function Report({ report }: { report: LeadershipReport }) {
  const t = useTranslations('Leadership');
  const localized = useLocalized();
  const dates = useDates();
  const workPage = useWorkPage();
  const { institution } = useWorkspace();
  const section = report.sections.find(({ id }) => id === report.sectionId);
  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <p className="hidden text-label print:block">{localized(institution.name)}</p>
        <h2 className="text-heading font-semibold">
          {t(`domains.${report.area}`)}, {dates.range(report.from, report.to)}
        </h2>
        <p className="text-label text-ink-secondary">
          {section
            ? localized(section.name)
            : t(report.whole ? 'analytics.whole' : 'analytics.part')}
        </p>
      </div>
      <Figures>
        {report.metrics.map((metric) => (
          <MetricFigure key={metric.key} metric={metric} href={workPage(metric.key)} />
        ))}
      </Figures>
      {report.trend ? <TrendChart trend={report.trend} /> : null}
      {report.tables.map((table) => (
        <ReportTable key={table.key} table={table} />
      ))}
      <p className="text-caption text-ink-muted">{t(`analytics.note_${report.area}`)}</p>
    </div>
  );
}

type Row = LeadershipTable['rows'][number];

function ReportTable({ table }: { table: LeadershipTable }) {
  const t = useTranslations('Leadership');
  const localized = useLocalized();
  const amount = useAmount();
  const title = t(`tables.${table.key}`);
  const columns: Column<Row>[] = [
    {
      key: 'name',
      header: t('common.name'),
      role: 'lead',
      cell: (row) => <span className="font-semibold">{localized(row.name)}</span>,
    },
    ...table.columns.map(({ key, unit }, index): Column<Row> => ({
      key,
      header: t(`measures.${key}`),
      align: 'end',
      cell: (row) => amount(row.values[index] ?? null, unit),
    })),
  ];
  return (
    <Card>
      <CardHeader title={title} />
      {table.rows.length === 0 ? (
        <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('analytics.emptyTable')}</p>
      ) : (
        <DataTable caption={title} columns={columns} rows={table.rows} getKey={(row) => row.id} />
      )}
    </Card>
  );
}

/** Saves the figures on screen. The API checks the right to take records away once more. */
function ExportButton({ report }: { report: LeadershipReport }) {
  const t = useTranslations('Leadership');
  const localized = useLocalized();
  const refusal = useRefusal('Leadership.errors');
  const { area, period, from, to, sectionId } = report;
  const save = useChange(() =>
    service.exportReport({
      area,
      period,
      from,
      to: period === 'custom' ? to : null,
      sectionId,
    }),
  );
  return (
    <Button
      variant="secondary"
      loading={save.isPending}
      onClick={() =>
        save.mutate(undefined, {
          onSuccess: ({ fileName, columns, rows }) => {
            saveTextFile(fileName, csvOf([columns.map(localized), ...rows]));
            toast.success(t('common.saved'));
          },
          onError: (error) => toast.error(refusal(error) ?? ''),
        })
      }
    >
      <Download aria-hidden />
      {t('common.export')}
    </Button>
  );
}
