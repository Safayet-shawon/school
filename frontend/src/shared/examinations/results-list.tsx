'use client';

import { BarChart3 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ExamSummary } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { ExamBadge } from './badges';
import { useExamOverview } from './queries';
import type { ExamBase } from './query';

/** Examinations that have marks or results. Only the controller also sees results in progress. */
export function ResultsListPage({ base }: { base: ExamBase }) {
  const t = useTranslations('Examinations.results');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const query = useExamOverview();
  const controller = base === '/examinations';
  const columns: Column<ExamSummary>[] = [
    {
      key: 'exam',
      header: t('exam'),
      role: 'lead',
      cell: (row) => (
        <>
          <span className="block font-semibold">{localized(row.name)}</span>
          <span className="block text-label text-ink-secondary">
            {row.classes.map(({ name }) => localized(name)).join(', ')}
          </span>
        </>
      ),
    },
    { key: 'days', header: t('days'), cell: (row) => dates.range(row.startsOn, row.endsOn) },
    {
      key: 'approved',
      header: t('approvedRegisters'),
      align: 'end',
      cell: ({ registers }) =>
        t('ofRegisters', {
          done: format.number(registers.approved + registers.published),
          all: format.number(registers.total),
        }),
    },
    {
      key: 'stage',
      header: t('stage'),
      cell: (row) => <ExamBadge kind="stage" value={row.stage} />,
    },
    {
      key: 'open',
      header: t('action'),
      role: 'action',
      align: 'end',
      cell: (row) => (
        <Button asChild size="sm" variant="secondary" className="max-md:w-full">
          <Link href={`${base}/results/${row.id}`}>
            {t('open')}
            <span className="sr-only">: {localized(row.name)}</span>
          </Link>
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader title={t('title')} description={t(controller ? 'about' : 'aboutPublished')} />
      <Card>
        <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
          {({ exams }) => {
            const rows = exams.filter(
              ({ stage, resultVersion }) =>
                resultVersion > 0 ||
                (controller && !['draft', 'cancelled', 'scheduled'].includes(stage)),
            );
            return rows.length === 0 ? (
              <StateMessage icon={BarChart3} title={t('none')} description={t('noneBody')} />
            ) : (
              <DataTable
                caption={t('title')}
                columns={columns}
                rows={rows}
                getKey={(row) => row.id}
              />
            );
          }}
        </QueryView>
      </Card>
    </>
  );
}
