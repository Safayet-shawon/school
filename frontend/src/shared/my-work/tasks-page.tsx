'use client';

import { ListChecks } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from '@/shared/staff/parts';
import { TaskItem } from '@/shared/staff/task-list';
import { useMyTasks, useRefreshMine } from './queries';

export function MyTasksPage() {
  const t = useTranslations('Hr.my');
  const query = useMyTasks();
  const refresh = useRefreshMine();
  return (
    <>
      <PageHeader title={t('tasks')} description={t('tasksBody')} />
      <QueryView query={query} loading={<LoadingCard />}>
        {({ items }) => (
          <Card>
            {items.length === 0 ? (
              <StateMessage icon={ListChecks} title={t('noTasks')} description={t('noTasksBody')} />
            ) : (
              <ul className="divide-y divide-line">
                {items.map((task) => (
                  <TaskItem key={task.id} task={task} mine onDone={refresh} />
                ))}
              </ul>
            )}
          </Card>
        )}
      </QueryView>
    </>
  );
}
