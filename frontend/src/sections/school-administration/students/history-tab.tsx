'use client';

import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { QueryView } from '@/shared/shell/query-view';
import { HistoryDays } from '../activity/history-days';
import { pageSize } from '../kit/first-view';
import { ListPagination } from '../kit/list-tools';
import { useStudentHistory } from './queries';

/** What was changed in this record, as far as the reader may know about it. */
export function HistoryTab({ studentId }: { studentId: string }) {
  const t = useTranslations('Students.history');
  const profile = useTranslations('Students.profile');
  const common = useTranslations('Common');
  const [page, setPage] = useState(1);
  const query = useStudentHistory(studentId, page, pageSize);
  return (
    <Card>
      <CardHeader title={profile('history')} description={t('body')} />
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(history) =>
          history.items.length === 0 ? (
            <StateMessage icon={History} title={t('none')} />
          ) : (
            <>
              <HistoryDays items={history.items} />
              <ListPagination pageInfo={history.pageInfo} onPageChange={setPage} />
            </>
          )
        }
      </QueryView>
    </Card>
  );
}
