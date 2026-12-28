'use client';

import { useTranslations } from 'next-intl';
import type { OwnCorrectiveTask, OwnSupport } from '@/api/types';
import { TaskBadge } from '../discipline/marks';
import { useDates } from '../forms/use-dates';
import { useDueText } from './homework-items';

const waiting = ['assigned', 'rescheduled', 'awaiting_review'] as const;

/** Work somebody still has to do or a teacher still has to look at. */
export const isOpenTask = ({ state }: Pick<OwnCorrectiveTask, 'state'>) =>
  (waiting as readonly string[]).includes(state);

export const openTasks = (support: OwnSupport) =>
  support.cases
    .flatMap((row) => row.tasks.filter(isOpenTask).map((task) => ({ task, subject: row.subject })))
    .toSorted((a, b) => a.task.dueOn.localeCompare(b.task.dueOn));

export function TaskItem({ task, today }: { task: OwnCorrectiveTask; today: string }) {
  const t = useTranslations('Portal.support');
  const dates = useDates();
  const due = useDueText(today);
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <p className="min-w-0 flex-1 basis-56 font-medium break-words whitespace-pre-line">
          {task.instructions}
        </p>
        <TaskBadge state={task.state} />
      </div>
      <p className="text-label text-ink-secondary">
        {isOpenTask(task) ? (
          <>
            <span className="font-semibold text-ink">{due(task.dueOn)}</span> ·{' '}
            {t('reviewOn', { date: dates.date(task.reviewOn) })}
          </>
        ) : (
          due(task.dueOn)
        )}
      </p>
    </div>
  );
}
