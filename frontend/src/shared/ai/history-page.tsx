'use client';

import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AiJob } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { JobButtons } from './job-panel';
import { DemoNotice, JobBadge } from './parts';
import { jobKeys, jobQueryOf } from './query';
import { isRunning, useAiJobs } from './queries';
import { useAiPaths } from './where';

export const toolNames = [
  'question_paper',
  'lesson_plan',
  'guardian_report',
  'management_report',
  'assistant',
] as const;

/** Where the result of a job can be seen. */
function useResult() {
  const { base, ofTool } = useAiPaths();
  return (job: AiJob) => {
    if (job.status !== 'completed') return null;
    if (job.conversationId) return ofTool('assistant', job.conversationId);
    if (job.draftIds.length > 1) return `${base}/drafts?tool=${job.tool}`;
    return job.draftIds[0] ? ofTool(job.tool, job.draftIds[0]) : null;
  };
}

export function JobRows({ jobs, empty }: { jobs: readonly AiJob[]; empty?: string }) {
  const t = useTranslations('Ai');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const resultOf = useResult();
  if (jobs.length === 0) {
    return <p className="px-4 pb-5 text-ink-secondary md:px-6">{empty}</p>;
  }
  return (
    <ul className="divide-y divide-line border-t border-line">
      {jobs.map((job) => {
        const href = resultOf(job);
        return (
          <li
            key={job.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-6"
          >
            <div className="min-w-0 flex-[1_1_16rem]">
              <p className="font-semibold">{localized(job.title)}</p>
              <p className="text-label text-ink-secondary">
                {t(`tool.${job.tool}`)} · {moment(job.createdAt)}
                {job.attempts > 1 ? ` · ${t('attempts', { count: job.attempts })}` : ''} ·{' '}
                {isRunning(job)
                  ? t('reserves', { credits: format.number(job.credits) })
                  : t('used', { credits: format.number(job.charged) })}
              </p>
            </div>
            <JobBadge status={job.status} />
            {href ? (
              <Button asChild size="sm" variant="secondary">
                <Link href={href}>
                  {t('open')}
                  <span className="sr-only">: {localized(job.title)}</span>
                </Link>
              </Button>
            ) : null}
            <JobButtons job={job} small />
          </li>
        );
      })}
    </ul>
  );
}

const statuses = [
  'queued',
  'processing',
  'completed',
  'failed',
  'timed_out',
  'cancelled',
  'limit_reached',
] as const;

/** Everything somebody asked the simulation to write. Nobody sees the list of another person. */
export function HistoryPage() {
  const t = useTranslations('Ai.history');
  const words = useTranslations('Ai');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const list = useUrlList(jobKeys);
  const query = useAiJobs(jobQueryOf(list.query));
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <DemoNotice />
      <Card>
        <ListToolbar
          filters={[
            {
              key: 'tool',
              label: words('toolLabel'),
              all: words('allTools'),
              options: toolNames
                .filter((value) => value !== 'management_report')
                .map((value) => ({ value, label: words(`tool.${value}`) })),
            },
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: statuses.map((value) => ({ value, label: words(`jobStatus.${value}`) })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={History}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="-mt-px aria-busy:opacity-60">
                <JobRows jobs={data.items} />
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
