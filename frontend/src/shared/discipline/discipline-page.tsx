'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { DisciplineOverview } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert, Skeleton } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { CaseList } from './case-list';
import { useDisciplineOverview } from './queries';
import type { DisciplineBase } from './query';
import { TaskList } from './task-list';

/** The start for everybody who works with cases. Teachers also find their reviews here. */
export function DisciplinePage({ base }: { base: DisciplineBase }) {
  const t = useTranslations('Discipline');
  const common = useTranslations('Common');
  const overview = useDisciplineOverview();
  const teacher = base === '/teacher/discipline';
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t(teacher ? 'aboutTeacher' : 'aboutOffice')}
        action={
          teacher && overview.data?.mayReport ? (
            <Button asChild size="lg" className="max-sm:w-full">
              <Link href="/teacher/discipline/new">
                <Plus aria-hidden />
                {t('report')}
              </Link>
            </Button>
          ) : null
        }
      />
      <QueryView
        query={overview}
        loading={
          <div role="status" aria-label={common('loading')} className="mb-4">
            <Skeleton className="h-24 rounded-card" />
          </div>
        }
      >
        {(data) => <Counts overview={data} base={base} />}
      </QueryView>
      {teacher ? (
        <PageTabs
          label={t('title')}
          tabs={[
            {
              value: 'cases',
              label: t('cases'),
              content: (
                <Card>
                  <CaseList base={base} />
                </Card>
              ),
            },
            {
              value: 'verification',
              label: t('verification'),
              content: (
                <Card>
                  <TaskList base={base} />
                </Card>
              ),
            },
          ]}
        />
      ) : (
        <WithReference>
          {(reference, lookup) => (
            <Card>
              <CaseList base={base} names={{ reference, lookup }} />
            </Card>
          )}
        </WithReference>
      )}
    </>
  );
}

const cards = {
  '/teacher/discipline': [
    ['waiting', '?view=waiting'],
    ['reviews', '?tab=verification'],
    ['followUp', '?view=follow_up'],
    ['mine', '?view=mine'],
    ['resolved', '?view=resolved'],
  ],
  '/admin/discipline': [
    ['waiting', '?view=waiting'],
    ['followUp', '?view=follow_up'],
    ['meetings', '/meetings'],
    ['resolved', '?view=resolved'],
  ],
  '/leadership/discipline': [
    ['waiting', '?view=waiting'],
    ['followUp', '?view=follow_up'],
    ['meetings', '/meetings'],
    ['resolved', '?view=resolved'],
  ],
} as const;

/** What is open, as numbers that lead to exactly those records. */
function Counts({ overview, base }: { overview: DisciplineOverview; base: DisciplineBase }) {
  const t = useTranslations('Discipline');
  const format = useFormat();
  return (
    <div className="mb-4 grid gap-4">
      {overview.warnings === null ? (
        <Alert tone="warning" title={t('noPolicy')}>
          {t('noPolicyBody')}
        </Alert>
      ) : overview.sample ? (
        <Alert tone="info" title={t('sample')} />
      ) : null}
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {cards[base].map(([key, to]) => (
          <li key={key}>
            {/* A full link, so that the tab and the filter of the address are read again. */}
            <Link
              href={`${base}${to}`}
              className="flex h-full min-h-20 flex-col justify-between gap-1 rounded-card border border-line bg-surface px-4 py-3 shadow-card transition-colors hover:border-primary-line hover:bg-canvas"
            >
              <span className="text-label text-ink-secondary">{t(`count.${key}`)}</span>
              <span className="text-title font-semibold tabular-nums">
                {format.number(overview.counts[key])}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
