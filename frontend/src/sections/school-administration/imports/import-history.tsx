'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileClock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { importsService, type ImportSubject } from '@/api/services/administration';
import type { ImportRun } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { pageSize } from '../kit/first-view';
import { ListPagination } from '../kit/list-tools';

const SkippedDialog = whenOpened(() =>
  import('./skipped-dialog').then((module) => module.SkippedDialog),
);

export function ImportHistory({ about }: { about: ImportSubject }) {
  const t = useTranslations('Admin.imports');
  const words = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const keys = useQueryKeys();
  const [page, setPage] = useState(1);
  const [shown, setShown] = useState<{ open: boolean; run: ImportRun | null }>({
    open: false,
    run: null,
  });
  const query = useQuery({
    queryKey: keys.admin.imports(about, page),
    queryFn: ({ signal }) => importsService.list({ about, page, pageSize }, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <Card aria-label={t('history')}>
      <CardHeader title={t('history')} />
      <QueryView query={query} loading={<SkeletonRows rows={3} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <StateMessage icon={FileClock} title={t('historyEmpty')} />
          ) : (
            <>
              <DataTable
                caption={t('history')}
                rows={data.items}
                getKey={(run) => run.id}
                columns={[
                  {
                    key: 'file',
                    header: t('file'),
                    role: 'lead',
                    cell: (run) => (
                      <>
                        <span className="block font-semibold">{run.fileName}</span>
                        <span className="block text-label text-ink-muted">
                          {t(`kind_${run.kind}`)}
                        </span>
                      </>
                    ),
                  },
                  {
                    key: 'when',
                    header: t('when'),
                    cell: (run) => format.dateTime(new Date(run.at), 'date'),
                  },
                  { key: 'by', header: t('by'), cell: (run) => localized(run.by) },
                  { key: 'added', header: t('added'), cell: (run) => format.number(run.added) },
                  {
                    key: 'skipped',
                    header: t('skipped'),
                    cell: (run) => format.number(run.skipped.length),
                  },
                  {
                    key: 'actions',
                    header: words('actions'),
                    role: 'action',
                    align: 'end',
                    cell: (run) =>
                      run.skipped.length > 0 ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`${words('details')}: ${run.fileName}`}
                          onClick={() => setShown({ open: true, run })}
                          className="max-md:w-full"
                        >
                          {words('details')}
                        </Button>
                      ) : null,
                  },
                ]}
              />
              <ListPagination pageInfo={data.pageInfo} onPageChange={setPage} />
            </>
          )
        }
      </QueryView>
      {shown.run ? (
        <SkippedDialog
          open={shown.open}
          onOpenChange={(open: boolean) => setShown((current) => ({ ...current, open }))}
          run={shown.run}
        />
      ) : null}
    </Card>
  );
}
