'use client';

import { ListChecks, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useCan } from '@/platform/workspace-context';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { useStaffTasks } from '@/shared/staff/queries';
import { taskKeys, taskQueryOf } from '@/shared/staff/query';
import { TaskItem } from '@/shared/staff/task-list';
import { TaskForm } from './task-form';

/** Who is responsible for what, and what became of it. */
export function DutiesPage({ today }: { today: string }) {
  const t = useTranslations('Hr.tasks');
  const words = useTranslations('Hr.taskStatus');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const can = useCan();
  const list = useUrlList(taskKeys);
  const query = useStaffTasks(taskQueryOf(list.query));
  const [form, setForm] = useState({ round: 0, open: false });
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          can('employees.manage') ? (
            <Button
              size="lg"
              className="max-sm:w-full"
              onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
            >
              <Plus aria-hidden />
              {t('assign')}
            </Button>
          ) : null
        }
      />
      <Card>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: (['assigned', 'in_progress', 'done', 'cancelled'] as const).map((value) => ({
                value,
                label: words(value),
              })),
            },
            {
              key: 'kind',
              label: t('kind'),
              all: t('allKinds'),
              options: (['task', 'duty'] as const).map((value) => ({ value, label: t(value) })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={ListChecks}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {data.items.map((task) => (
                    <TaskItem key={task.id} task={task} />
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
      {form.round > 0 ? (
        <TaskForm
          key={form.round}
          today={today}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
        />
      ) : null}
    </>
  );
}
