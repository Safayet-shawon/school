'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import {
  ChevronRight,
  CircleCheck,
  FileCheck,
  IdCard,
  LifeBuoy,
  NotebookPen,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useHasModule } from '@/platform/workspace-context';
import { addDays } from '../school-time';
import { useDueText } from './homework-items';
import { useOwnExams, useOwnHomework, useOwnSupport } from './queries';
import { openTasks } from './support-parts';
import { useWho } from './who';

export interface Step {
  key: string;
  icon: LucideIcon;
  title: string;
  detail: string;
  href: string;
  /** The day it matters. The earliest comes first. */
  on: string;
}

/**
 * What needs somebody, the most urgent first. Everything here is read from a record that the
 * page behind it shows as well, so nothing is counted twice or made up.
 */
export function NextSteps({
  today,
  extra = [],
  also = [],
}: {
  today: string;
  /** Steps only a guardian has, for example an answer the school waits for. */
  extra?: readonly Step[];
  also?: readonly UseQueryResult<unknown>[];
}) {
  const t = useTranslations('Portal.steps');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const due = useDueText(today);
  const { base } = useWho();
  const homework = useOwnHomework();
  const exams = useOwnExams();
  const hasExams = useHasModule()('examinations');
  const support = useOwnSupport();
  // A school without the module has no examinations to wait for.
  const queries = [homework, ...(hasExams ? [exams] : []), support, ...also];
  const soon = addDays(today, 3);
  const steps: Step[] = [
    ...extra,
    ...(support.data ? openTasks(support.data) : []).map(({ task }): Step => ({
      key: task.id,
      icon: LifeBuoy,
      title: task.instructions,
      detail: `${t('task')} · ${due(task.dueOn)}`,
      href: `${base}/support`,
      on: task.dueOn,
    })),
    ...(homework.data ?? [])
      .filter((row) => row.mark === 'pending' && row.dueOn >= today && row.dueOn <= soon)
      .map((row): Step => ({
        key: row.id,
        icon: NotebookPen,
        title: row.title,
        detail: `${localized(row.subject.name)} · ${due(row.dueOn)}`,
        href: `${base}/homework`,
        on: row.dueOn,
      })),
    ...(exams.data ?? [])
      .filter((row) => !row.over)
      .flatMap((row): Step[] => {
        const next = row.sessions.find(({ date }) => date >= today);
        return [
          ...(row.admitCard === 'available'
            ? [
                {
                  key: `card-${row.examId}`,
                  icon: IdCard,
                  title: t('card'),
                  detail: localized(row.exam),
                  href: `${base}/exams/admit-cards/${row.examId}`,
                  on: row.startsOn,
                },
              ]
            : []),
          ...(next && next.date <= soon
            ? [
                {
                  key: next.sessionId,
                  icon: FileCheck,
                  title: t('exam', { subject: localized(next.subject.name) }),
                  detail: `${localized(row.exam)} · ${due(next.date)}`,
                  href: `${base}/exams`,
                  on: next.date,
                },
              ]
            : []),
        ];
      }),
  ].toSorted((a, b) => a.on.localeCompare(b.on));
  const failed = queries.filter((query) => query.isError && query.data === undefined);
  const waiting = queries.some((query) => query.isPending);
  return (
    <Card aria-labelledby="next-steps" className="overflow-hidden">
      <CardHeader title={t('title')} titleId="next-steps" />
      {failed.length > 0 ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 md:px-6"
        >
          <p className="text-label">{t('failed')}</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => failed.forEach((query) => void query.refetch())}
          >
            {common('retry')}
          </Button>
        </div>
      ) : null}
      {steps.length > 0 ? (
        <ul className="divide-y divide-line border-t border-line">
          {steps.map(({ key, icon: Icon, title, detail, href }) => (
            <li key={key}>
              <Link
                href={href}
                className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
              >
                <Icon className="size-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold">{title}</span>
                  <span className="block text-label text-ink-secondary">{detail}</span>
                </span>
                <ChevronRight className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : waiting ? (
        <SkeletonRows rows={2} label={common('loading')} />
      ) : failed.length === 0 ? (
        <p className="flex items-start gap-3 border-t border-line px-4 py-4 text-ink-secondary md:px-6">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          {t('none')}
        </p>
      ) : null}
    </Card>
  );
}
