'use client';

import { Check, Play, RotateCcw, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { myStaffService, staffService } from '@/api/services/staff';
import type { StaffTask, StaffTaskStatus } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Disclosure } from '@/design-system/components/collapsible';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '@/shared/forms/use-dates';
import { TaskBadge } from './badges';
import { HistoryList, PersonLine, StaffStep } from './parts';

/** Duties and tasks. The person says how far the own work is; the office can only call it off. */
export function TaskItem({
  task,
  mine,
  onDone,
}: {
  task: StaffTask;
  mine?: boolean;
  onDone?: () => unknown;
}) {
  const t = useTranslations('Hr.tasks');
  const localized = useLocalized();
  const dates = useDates();
  const title = localized(task.title);
  const move = (status: StaffTaskStatus) => (note: string, submissionKey: string) => {
    const body = { version: task.version, submissionKey, status, note };
    if (!mine) return staffService.moveTask(task.id, body);
    return myStaffService.moveTask(task.id, body).then((result) => {
      void onDone?.();
      return result;
    });
  };
  const running = task.status === 'assigned' || task.status === 'in_progress';
  return (
    <li className="px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold wrap-anywhere">{title}</h2>
            <TaskBadge status={task.status} overdue={task.overdue} />
            <Badge>{t(task.kind)}</Badge>
          </div>
          {task.details ? <p className="mt-1 wrap-anywhere">{task.details}</p> : null}
          <p className="mt-1 text-label text-ink-secondary">
            {task.until
              ? dates.range(task.from, task.until)
              : t('since', { date: dates.date(task.from) })}
            {' · '}
            {t('assignedBy', { name: localized(task.assignedBy) })}
          </p>
          {mine ? null : (
            <div className="mt-2">
              <PersonLine person={task.employee} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2 empty:hidden max-sm:w-full">
          {mine && task.may.progress && task.status === 'assigned' ? (
            <StaffStep
              label={t('start')}
              about={title}
              icon={<Play aria-hidden />}
              variant="secondary"
              title={t('startTitle')}
              description={title}
              facts={[task.id, task.version, 'in_progress']}
              send={move('in_progress')}
              done={t('started')}
            />
          ) : null}
          {mine && task.may.progress && running ? (
            <StaffStep
              label={t('finish')}
              about={title}
              icon={<Check aria-hidden />}
              title={t('finishTitle')}
              description={title}
              reason="optional"
              facts={[task.id, task.version, 'done']}
              send={move('done')}
              done={t('finished')}
            />
          ) : null}
          {mine && task.may.progress && task.status === 'done' ? (
            <StaffStep
              label={t('reopen')}
              about={title}
              icon={<RotateCcw aria-hidden />}
              variant="secondary"
              title={t('reopenTitle')}
              description={title}
              reason="optional"
              facts={[task.id, task.version, 'in_progress']}
              send={move('in_progress')}
              done={t('reopened')}
            />
          ) : null}
          {!mine && task.may.cancel ? (
            <StaffStep
              label={t('cancel')}
              about={title}
              icon={<X aria-hidden />}
              variant="secondary"
              tone="danger"
              title={t('cancelTitle')}
              description={t('cancelBody')}
              reason="required"
              facts={[task.id, task.version, 'cancelled']}
              send={move('cancelled')}
              done={t('cancelled')}
            />
          ) : null}
        </div>
      </div>
      <Disclosure title={t('history')} className="mt-1" triggerClassName="text-label">
        <div className="pt-1 pb-2">
          <HistoryList lines={task.history} />
        </div>
      </Disclosure>
    </li>
  );
}
