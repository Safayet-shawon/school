'use client';

import { CalendarCheck, ListChecks } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { CorrectiveTaskItem } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { ListPagination } from '@/shared/records/list-tools';
import { firstPage } from '@/shared/records/first-view';
import { QueryView } from '@/shared/shell/query-view';
import { TaskBadge } from './marks';
import { useCorrectiveTasks } from './queries';
import type { DisciplineBase } from './query';
import { useDisciplineWords } from './use-words';

const VerifyForm = whenOpened(() => import('./verify-form').then((module) => module.VerifyForm));

/** Corrective work the reader reviews: what is due now, and what comes with a later lesson. */
export function TaskList({ base }: { base: DisciplineBase }) {
  const t = useTranslations('Discipline');
  const common = useTranslations('Common');
  const [page, setPage] = useState(1);
  const query = useCorrectiveTasks({ ...firstPage(), page });
  return (
    <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
      {(data) =>
        data.items.length === 0 ? (
          <StateMessage icon={ListChecks} title={t('noTasks')} description={t('noTasksBody')} />
        ) : (
          <>
            <TaskRows items={data.items} base={base} />
            <ListPagination pageInfo={data.pageInfo} onPageChange={setPage} />
          </>
        )
      }
    </QueryView>
  );
}

export function TaskRows({
  items,
  base,
}: {
  items: readonly CorrectiveTaskItem[];
  base: DisciplineBase;
}) {
  const [form, setForm] = useState<{ key: number; open: boolean; item: CorrectiveTaskItem | null }>(
    { key: 0, open: false, item: null },
  );
  return (
    <>
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <TaskRow
            key={item.task.id}
            item={item}
            base={base}
            onVerify={() => setForm(({ key }) => ({ key: key + 1, open: true, item }))}
          />
        ))}
      </ul>
      {form.item ? (
        <VerifyForm
          key={form.key}
          open={form.open}
          onOpenChange={(open: boolean) => setForm((now) => ({ ...now, open }))}
          task={form.item.task}
          student={form.item.student}
        />
      ) : null}
    </>
  );
}

function TaskRow({
  item: { task, student, section, caseId },
  base,
  onVerify,
}: {
  item: CorrectiveTaskItem;
  base: DisciplineBase;
  onVerify: () => void;
}) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const words = useDisciplineWords();
  const name = localized(student.name);
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 py-4 md:px-6">
      <div className="min-w-0 flex-1 basis-64">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold">{name}</span>
          <TaskBadge state={task.state} />
        </p>
        <p className="text-label text-ink-secondary">
          {localized(section.name)} · {t('roll', { roll: format.number(student.roll) })}
        </p>
        <p className="mt-1.5 break-words">{task.instructions}</p>
        <p className="mt-1 flex items-start gap-1.5 text-label text-ink-secondary">
          <CalendarCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          {task.reviewLesson
            ? t('reviewIn', { lesson: words.lesson(task.reviewLesson) })
            : t('reviewOn', { date: dates.date(task.reviewOn) })}
        </p>
        {task.lessonMoved ? (
          <p className="mt-1 text-label font-semibold text-warning">{t('lessonMoved')}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 max-sm:w-full">
        {task.mayVerify ? (
          <Button className="max-sm:flex-1" onClick={onVerify}>
            {t('verify')}
            <span className="sr-only">: {name}</span>
          </Button>
        ) : null}
        {caseId ? (
          <Button asChild variant="secondary" className="max-sm:flex-1">
            <Link href={`${base}/${caseId}`}>
              {t('openCase')}
              <span className="sr-only">: {name}</span>
            </Link>
          </Button>
        ) : null}
      </div>
    </li>
  );
}
