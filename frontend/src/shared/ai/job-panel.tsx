'use client';

import { ArrowRight, Ban, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { aiService } from '@/api/services/ai';
import type { AiJob } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { QueryView } from '@/shared/shell/query-view';
import { JobBadge } from './parts';
import { isRunning, useAiJob, useAiKeys } from './queries';
import { useAiPaths } from './where';

/** Stops a job, or tries the same one again. A second press starts no second attempt. */
export function JobButtons({ job, small = false }: { job: AiJob; small?: boolean }) {
  const t = useTranslations('Ai.job');
  const keys = useAiKeys();
  const localized = useLocalized();
  const refusal = useRefusal('Ai.errors');
  const keyFor = useSubmissionKey();
  const cancel = useChange(
    () => aiService.cancel(job.id, { attempt: job.attempts }),
    keys.job(job.id),
  );
  const retry = useChange(
    () =>
      aiService.retry(job.id, {
        attempt: job.attempts,
        submissionKey: keyFor([job.id, job.attempts]),
      }),
    keys.job(job.id),
  );
  const error = cancel.error ?? retry.error;
  const about = <span className="sr-only">: {localized(job.title)}</span>;
  const size = small ? 'sm' : undefined;
  if (!job.may.cancel && !job.may.retry) return null;
  return (
    <div className="grid justify-items-start gap-2">
      {job.may.cancel ? (
        <Button
          variant="secondary"
          size={size}
          loading={cancel.isPending}
          onClick={() => cancel.mutate()}
        >
          <Ban aria-hidden />
          {t('cancel')}
          {about}
        </Button>
      ) : null}
      {job.may.retry ? (
        <Button
          variant={small ? 'secondary' : 'primary'}
          size={size}
          loading={retry.isPending}
          onClick={() => retry.mutate()}
        >
          <RotateCcw aria-hidden />
          {t('retry')}
          {about}
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="text-label text-danger">
          {refusal(error)}
        </p>
      ) : null}
    </div>
  );
}

/** What a job is doing, in words and as a bar, and what can be done about it. */
export function JobState({ job }: { job: AiJob }) {
  const t = useTranslations('Ai.job');
  const format = useFormat();
  const { base } = useAiPaths();
  if (isRunning(job)) {
    return (
      <div className="grid gap-2">
        <div
          role="progressbar"
          aria-label={t('progress')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={job.progress}
          className="h-2 overflow-hidden rounded-full bg-sunken"
        >
          <span
            className="block h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${Math.max(4, job.progress)}%` }}
          />
        </div>
        <p role="status" className="text-label text-ink-secondary">
          {t(job.status === 'queued' ? 'queued' : 'processing')}
        </p>
      </div>
    );
  }
  if (job.status === 'completed') {
    return (
      <p role="status" className="text-ink-secondary">
        {t('completed', { credits: format.number(job.charged) })}
      </p>
    );
  }
  const reason = job.failure === 'no_access' ? 'no_access' : job.status;
  return (
    <Alert
      live
      tone={job.status === 'cancelled' ? 'info' : 'warning'}
      title={t(`ended.${reason as 'failed'}`)}
    >
      {t(`endedBody.${reason as 'failed'}`)}{' '}
      {job.status === 'limit_reached' ? (
        <Link href={`${base}/usage`} className="font-semibold text-primary underline">
          {t('seeUsage')}
        </Link>
      ) : null}
    </Alert>
  );
}

/** Follows one job on the page that started it. Closing the page does not stop the work. */
export function JobPanel({
  jobId,
  open,
  again,
}: {
  jobId: string;
  /** Offered once there is something to open. */
  open?: (job: AiJob) => ReactNode;
  /** A way back to the form. */
  again?: ReactNode;
}) {
  const common = useTranslations('Common');
  const localized = useLocalized();
  const query = useAiJob(jobId);
  return (
    <Card className="grid gap-4 p-4 md:p-6">
      <QueryView query={query} loading={<SkeletonRows rows={2} label={common('loading')} />}>
        {(job) => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-heading font-semibold">{localized(job.title)}</h2>
              <JobBadge status={job.status} />
            </div>
            <JobState job={job} />
            <div className="flex flex-wrap items-start gap-2">
              {job.status === 'completed' ? open?.(job) : null}
              <JobButtons job={job} />
              {isRunning(job) ? null : again}
            </div>
          </>
        )}
      </QueryView>
    </Card>
  );
}

/** Leads to the draft a job made, or to the list when it made several. */
export function OpenDraft({ job }: { job: AiJob }) {
  const t = useTranslations('Ai.job');
  const { base, ofTool } = useAiPaths();
  const [first] = job.draftIds;
  const href =
    job.draftIds.length === 1 ? ofTool(job.tool, first) : `${base}/drafts?tool=${job.tool}`;
  if (!first || !href) return null;
  return (
    <Button asChild>
      <Link href={href}>
        {t('openDraft', { count: job.draftIds.length })}
        <ArrowRight aria-hidden />
      </Link>
    </Button>
  );
}
