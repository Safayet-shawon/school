'use client';

import {
  BookOpenCheck,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  ListChecks,
  NotebookPen,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { TeacherTask } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDates } from '@/shared/forms/use-dates';

const FollowUpForm = whenOpened(() =>
  import('@/shared/teaching/follow-up-form').then((module) => module.FollowUpForm),
);

const looks: Record<TeacherTask['kind'], LucideIcon> = {
  attendance: ClipboardCheck,
  record: NotebookPen,
  progress: BookOpenCheck,
  homework: ListChecks,
};
const few = 5;

/** Only what is really missing in the records. An empty list means the work is done. */
export function TaskList({ tasks, today }: { tasks: readonly TeacherTask[]; today: string }) {
  const t = useTranslations('Teaching.day');
  const localized = useLocalized();
  const dates = useDates();
  const [all, setAll] = useState(false);
  const [form, setForm] = useState<{ key: number; open: boolean; id: string; title: string }>({
    key: 0,
    open: false,
    id: '',
    title: '',
  });
  const row = (task: TeacherTask) => {
    const Icon = looks[task.kind];
    return (
      <>
        <Icon className="mt-0.5 size-5 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
        <span className="min-w-0 flex-1 text-left">
          <span className="block font-semibold">
            {t(`task_${task.kind}`, { count: task.count ?? 0 })}
          </span>
          <span className="block text-label break-words text-ink-secondary">
            {localized(task.title)}
            {task.kind === 'homework' ? `, ${localized(task.section.name)}` : null} ·{' '}
            {task.kind === 'homework'
              ? t('dueOn', { date: dates.date(task.date) })
              : task.date === today
                ? t('todayWord')
                : dates.date(task.date)}
          </span>
        </span>
        <ChevronRight className="mt-0.5 size-4.5 shrink-0 text-ink-muted" aria-hidden />
      </>
    );
  };
  const styles =
    'flex w-full items-start gap-3 px-4 py-3.5 transition-colors hover:bg-canvas focus-visible:-outline-offset-2 md:px-6';
  const hrefOf = ({ kind, targetId, section }: TeacherTask) =>
    kind === 'attendance'
      ? `/teacher/attendance/${targetId}`
      : kind === 'record'
        ? `/teacher/classroom/${targetId}`
        : `/teacher/syllabus/${targetId}?sectionId=${section.id}`;
  return (
    <Card aria-labelledby="teacher-tasks">
      <CardHeader title={t('tasks')} titleId="teacher-tasks" />
      {tasks.length === 0 ? (
        <p className="flex items-center gap-3 border-t border-line px-4 py-5 text-ink-secondary md:px-6">
          <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
          {t('noTasks')}
        </p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {(all ? tasks : tasks.slice(0, few)).map((task) => (
            <li key={task.id}>
              {task.kind === 'homework' ? (
                <button
                  type="button"
                  className={styles}
                  onClick={() =>
                    setForm(({ key }) => ({
                      key: key + 1,
                      open: true,
                      id: task.targetId,
                      title: `${localized(task.title)}, ${localized(task.section.name)}`,
                    }))
                  }
                >
                  {row(task)}
                </button>
              ) : (
                <Link href={hrefOf(task)} className={styles}>
                  {row(task)}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {tasks.length > few ? (
        <div className="border-t border-line px-4 py-2 md:px-6">
          <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>
            {t(all ? 'fewer' : 'more', { count: tasks.length })}
          </Button>
        </div>
      ) : null}
      <FollowUpForm
        key={form.key}
        open={form.open}
        onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
        homeworkId={form.id}
        title={form.title}
      />
    </Card>
  );
}
