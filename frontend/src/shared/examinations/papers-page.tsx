'use client';

import { FileLock, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PaperSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { ExamBadge } from './badges';
import { usePapers } from './queries';
import { paperKeys, paperQueryOf, type ExamBase } from './query';

/** Papers somebody wrote or reviews. The list names them and shows nothing of what is in them. */
export function PapersPage({ base }: { base: ExamBase }) {
  const t = useTranslations('Examinations.papers');
  const words = useTranslations('Examinations');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const list = useUrlList(paperKeys);
  const query = usePapers(paperQueryOf(list.query));
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          <Button asChild size="lg" className="max-sm:w-full">
            <Link href={`${base}/question-papers/new`}>
              <Plus aria-hidden />
              {t('add')}
            </Link>
          </Button>
        }
      />
      <Alert tone="info" title={t('secretTitle')} className="mb-4">
        {t('secretBody')}
      </Alert>
      <Card>
        <ListToolbar
          filters={[
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: (['draft', 'in_review', 'approved', 'locked'] as const).map((value) => ({
                value,
                label: words(`paperStatus.${value}`),
              })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={FileLock}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <DataTable<PaperSummary>
                  caption={t('title')}
                  rows={data.items}
                  getKey={(row) => row.id}
                  columns={[
                    {
                      key: 'paper',
                      header: t('paper'),
                      role: 'lead',
                      cell: (row) => (
                        <>
                          <span className="block font-semibold">{row.reference}</span>
                          <span className="block text-label text-ink-secondary">
                            {localized(row.subject.name)}, {localized(row.class.name)} ·{' '}
                            {localized(row.exam.name)}
                          </span>
                        </>
                      ),
                    },
                    {
                      key: 'marks',
                      header: t('marks'),
                      align: 'end',
                      cell: (row) =>
                        t('marksOf', {
                          marks: format.number(row.marks),
                          expected: format.number(row.expectedMarks),
                        }),
                    },
                    { key: 'author', header: t('author'), cell: (row) => localized(row.author) },
                    { key: 'changed', header: t('changed'), cell: (row) => moment(row.updatedAt) },
                    {
                      key: 'status',
                      header: admin('status'),
                      cell: (row) => (
                        <span className="flex flex-wrap gap-1.5">
                          <ExamBadge kind="paperStatus" value={row.status} />
                          {row.returned !== null ? (
                            <Badge tone="warning">{t('returnedShort')}</Badge>
                          ) : null}
                        </span>
                      ),
                    },
                    {
                      key: 'open',
                      header: t('action'),
                      role: 'action',
                      align: 'end',
                      cell: (row) => (
                        <Button asChild size="sm" variant="secondary" className="max-md:w-full">
                          <Link href={`${base}/question-papers/${row.id}`}>
                            {t('open')}
                            <span className="sr-only">: {row.reference}</span>
                          </Link>
                        </Button>
                      ),
                    },
                  ]}
                />
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
