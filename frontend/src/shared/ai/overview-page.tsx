'use client';

import {
  BookOpen,
  ChartNoAxesCombined,
  ChevronRight,
  FileQuestion,
  Gauge,
  HeartHandshake,
  History,
  Inbox,
  MailOpen,
  MessagesSquare,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AiOverview, Permission } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere } from '@/platform/workspace-context';
import type { WorkspaceSlug } from '@/platform/navigation/workspaces';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { DraftRows } from './drafts-page';
import { JobRows } from './history-page';
import { AllowanceMeter } from './usage-page';
import { useAiOverview } from './queries';
import { useAiPaths } from './where';

const tools = [
  ['questions', 'ai.questions', FileQuestion, ['teacher', 'examinations']],
  ['lesson-plans', 'ai.lessons', BookOpen, ['teacher']],
  ['insights', 'ai.insights', ChartNoAxesCombined, ['teacher', 'leadership']],
  ['support', 'ai.support', HeartHandshake, ['teacher', 'leadership']],
  ['reports', 'ai.reports', MailOpen, ['teacher', 'leadership']],
  ['assistant', 'ai.assistant', MessagesSquare, ['leadership']],
] as const satisfies readonly (readonly [
  string,
  Permission,
  LucideIcon,
  readonly WorkspaceSlug[],
])[];

const places = [
  ['drafts', Inbox],
  ['history', History],
  ['usage', Gauge],
] as const;

/** The door to the AI workspace: what may be used, what waits for a person, and what is left. */
export function AiOverviewPage() {
  const t = useTranslations('Ai.overview');
  const common = useTranslations('Common');
  const { base, slug } = useAiPaths();
  const may = useCanAnywhere();
  const query = useAiOverview();
  const own = tools.filter(
    ([, permission, , slugs]) =>
      may(permission) && (slugs as readonly WorkspaceSlug[]).includes(slug),
  );
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <Alert tone="info" title={t('demoTitle')} className="mb-5">
        {t('demoBody')}
      </Alert>
      <Card className="mb-4 overflow-hidden">
        <CardHeader title={t('tools')} />
        <ul className="-mb-px grid divide-y divide-line border-t border-line md:grid-cols-2 md:divide-y-0 xl:grid-cols-3">
          {own.map(([path, , Icon]) => (
            <li key={path} className="md:border-b md:border-line">
              <Link
                href={`${base}/${path}`}
                className="group flex h-full items-start gap-3 px-4 py-4 transition-colors hover:bg-sunken focus-visible:-outline-offset-2 md:px-6"
              >
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(`tool.${path}.title`)}</span>
                  <span className="block text-label text-ink-secondary">
                    {t(`tool.${path}.body`)}
                  </span>
                </span>
                <ChevronRight aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <QueryView
        query={query}
        loading={
          <Card className="p-5">
            <SkeletonRows rows={5} label={common('loading')} />
          </Card>
        }
      >
        {(data) => <Work data={data} base={base} />}
      </QueryView>
    </>
  );
}

function Work({ data, base }: { data: AiOverview; base: string }) {
  const t = useTranslations('Ai.overview');
  const format = useFormat();
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
      <div className="grid min-w-0 gap-4">
        <Card>
          <CardHeader
            title={t('drafts')}
            description={
              data.toReview > 0 ? t('toReview', { count: data.toReview }) : t('nothingToReview')
            }
          />
          <DraftRows drafts={data.drafts} empty={t('noDrafts')} />
        </Card>
        <Card>
          <CardHeader title={t('recent')} />
          <JobRows jobs={data.jobs} empty={t('noJobs')} />
        </Card>
      </div>
      <Card className="overflow-hidden">
        <CardHeader title={t('usage')} description={t('simulatedCredits')} />
        <div className="px-4 pb-4 md:px-6">
          <AllowanceMeter label={t('mine')} allowance={data.usage.personal} />
        </div>
        <ul className="divide-y divide-line border-t border-line">
          {places.map(([path, Icon]) => (
            <li key={path}>
              <Link
                href={`${base}/${path}`}
                className="flex min-h-12 items-center gap-3 px-4 text-label font-semibold hover:bg-sunken focus-visible:-outline-offset-2 md:px-6"
              >
                <Icon aria-hidden className="size-4 text-ink-muted" />
                <span className="flex-1">{t(`place.${path}`)}</span>
                {path === 'drafts' && data.toReview > 0 ? (
                  <span className="tabular-nums">{format.number(data.toReview)}</span>
                ) : null}
                <ChevronRight aria-hidden className="size-4 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
