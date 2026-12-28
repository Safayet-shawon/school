'use client';

import { useTranslations } from 'next-intl';
import { SkeletonRows } from '@/design-system/components/states';
import { firstPage } from '@/shared/records/first-view';
import { QueryView } from '@/shared/shell/query-view';
import { useCorrectiveTasks } from './queries';
import { TaskRows } from './task-list';

/** Corrective work that belongs to this very lesson, so that nobody has to remember it. */
export function LessonReviews({ lessonId }: { lessonId: string }) {
  const t = useTranslations('Discipline');
  const common = useTranslations('Common');
  const query = useCorrectiveTasks({ ...firstPage(), pageSize: 50, lessonId });
  return (
    <QueryView query={query} loading={<SkeletonRows rows={1} label={common('loading')} />}>
      {(data) =>
        data.items.length === 0 ? (
          <p className="px-4 py-4 text-ink-secondary md:px-6">{t('noLessonReviews')}</p>
        ) : (
          <TaskRows items={data.items} base="/teacher/discipline" />
        )
      }
    </QueryView>
  );
}
