'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { DashboardSummary } from '@/api/types';
import { useFormat } from '@/i18n/use-format';
import { Skeleton } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';
import { useCan } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { useSummary } from './queries';

const frame =
  'grid grid-cols-2 overflow-hidden rounded-card border border-line bg-line gap-px shadow-card xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none';
const cell = 'block bg-surface px-4 py-3 md:px-6 md:py-5';

export function SummaryStrip() {
  const t = useTranslations('Dashboard.stats');
  const common = useTranslations('Common');
  const query = useSummary();
  const figures = useCan()('approvals.view') ? 4 : 3;
  if (query.error && !query.data) {
    return (
      <div className="rounded-card border border-line bg-surface">
        <QueryView query={query} name={t('title')} loading={null}>
          {() => null}
        </QueryView>
      </div>
    );
  }
  return (
    <QueryView
      query={query}
      loading={
        <div role="status" aria-label={common('loading')} className={frame}>
          {Array.from({ length: figures }, (_, index) => (
            <div key={index} className={cell}>
              <Skeleton className="h-5 w-28 max-w-full" />
              <Skeleton className="mt-2 h-8 w-20" />
              <Skeleton className="mt-2.5 h-4 w-32 max-w-full" />
            </div>
          ))}
        </div>
      }
    >
      {(summary) => <Figures summary={summary} />}
    </QueryView>
  );
}

function Figures({ summary }: { summary: DashboardSummary }) {
  const t = useTranslations('Dashboard.stats');
  const format = useFormat();
  const count = (value: number) => format.number(value, 'integer');
  const { students, attendance, staff, approvals } = summary;
  const groups = [staff.teaching, staff.support];
  const add = (pick: (group: (typeof groups)[number]) => number) =>
    groups.reduce((sum, group) => sum + pick(group), 0);

  return (
    <dl className={frame}>
      <Figure
        label={t('students')}
        value={count(students.enrolled)}
        beside={t('studentsSplit', { girls: count(students.girls), boys: count(students.boys) })}
        note={t('studentsNote', { count: count(students.joinedThisMonth) })}
      />
      <Figure
        label={t('present')}
        value={count(attendance.present)}
        beside={t('presentRate', { rate: format.number(attendance.rate, 'percent') })}
        note={t('presentNote', { change: format.number(attendance.rateChange, 'signed') })}
      />
      <Figure
        label={t('staff')}
        value={count(add((group) => group.present + group.late))}
        beside={t('staffTotal', { total: count(add((group) => group.total)) })}
        note={t('staffNote', {
          leave: count(add((group) => group.onLeave)),
          absent: count(add((group) => group.absent)),
        })}
      />
      {approvals ? (
        <Figure
          label={
            <Link
              href="/admin/approvals"
              className="rounded-xs text-primary underline-offset-4 hover:underline"
            >
              {t('approvals')}
            </Link>
          }
          value={count(approvals.pending)}
          beside={t('approvalsUnit', { count: approvals.pending })}
          note={t('approvalsNote', { count: approvals.dueToday })}
        />
      ) : null}
    </dl>
  );
}

function Figure({
  label,
  value,
  beside,
  note,
}: {
  label: ReactNode;
  value: string;
  beside: string;
  note: string;
}) {
  return (
    <div className={cell}>
      <dt className="text-label font-medium text-ink-secondary">{label}</dt>
      <dd>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-figure font-semibold tracking-[-0.015em] bn:tracking-normal">
            {value}
          </span>
          <span className="text-caption text-ink-secondary">{beside}</span>
        </span>
        <span className="block text-caption text-ink-muted">{note}</span>
      </dd>
    </div>
  );
}
