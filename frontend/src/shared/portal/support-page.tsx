'use client';

import { HeartHandshake } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OwnSupport, OwnSupportCase } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { CaseBadge, LevelMark } from '../discipline/marks';
import { useDates } from '../forms/use-dates';
import { PageHeader } from '../records/page-header';
import { QueryView } from '../shell/query-view';
import { CardSkeleton, Quiet, WithDay } from './parts';
import { useOwnSupport } from './queries';
import { openTasks, TaskItem } from './support-parts';
import { useWho } from './who';

/** What to do next, the warning level in force, and how earlier matters ended. */
export function SupportPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.support');
  const { own } = useWho();
  const query = useOwnSupport();
  return (
    <>
      <PageHeader
        title={shell('nav_own_support')}
        description={t(own ? 'aboutOwn' : 'aboutChild')}
      />
      <WithDay>
        {({ date }) => (
          <QueryView query={query} loading={<CardSkeleton />}>
            {(support) => <Support support={support} today={date} />}
          </QueryView>
        )}
      </WithDay>
    </>
  );
}

function Support({ support, today }: { support: OwnSupport; today: string }) {
  const t = useTranslations('Portal.support');
  const dates = useDates();
  const { warning, cases } = support;
  const open = openTasks(support);
  return (
    <div className="grid max-w-5xl grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card aria-labelledby="open-tasks">
        <CardHeader title={t('tasks')} titleId="open-tasks" />
        {open.length === 0 ? (
          <Quiet>{t('noTasks')}</Quiet>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {open.map(({ task }) => (
              <li key={task.id} className="px-4 py-4 md:px-6">
                <TaskItem task={task} today={today} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card aria-labelledby="warning-level" className="lg:[grid-column:2] lg:row-start-1">
        <CardHeader title={t('warning')} titleId="warning-level" />
        <div className="grid gap-2 border-t border-line px-4 py-4 md:px-6">
          <LevelMark level={warning.level} name={warning.name} />
          <p className="text-label text-ink-secondary">
            {warning.level === 0
              ? t('noWarningBody')
              : warning.endsOn
                ? t('warningUntil', { date: dates.date(warning.endsOn) })
                : t('warningBody')}
          </p>
        </div>
      </Card>
      <Card aria-labelledby="support-history" className="lg:col-span-2">
        <CardHeader
          title={t('history')}
          titleId="support-history"
          description={t('historyAbout')}
        />
        {cases.length === 0 ? (
          <div className="border-t border-line">
            <StateMessage icon={HeartHandshake} title={t('none')} description={t('noneBody')} />
          </div>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {cases.map((row) => (
              <Case key={row.id} row={row} today={today} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Case({ row, today }: { row: OwnSupportCase; today: string }) {
  const t = useTranslations('Portal.support');
  const words = useTranslations('Discipline');
  const format = useFormat();
  const localized = useLocalized();
  const dates = useDates();
  return (
    <li className="grid gap-4 px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <div>
          <h3 className="font-semibold">
            {words(`category.${row.category}`)}
            {row.subject ? `, ${localized(row.subject.name)}` : ''}
          </h3>
          <p className="text-label text-ink-secondary">
            {dates.date(row.occurredOn)} · {words('level', { level: format.number(row.level) })}
          </p>
        </div>
        <CaseBadge status={row.status} />
      </div>
      {row.tasks.length > 0 ? (
        <ul className="grid gap-3 rounded-control bg-canvas p-3.5">
          {row.tasks.map((task) => (
            <li key={task.id}>
              <TaskItem task={task} today={today} />
            </li>
          ))}
        </ul>
      ) : null}
      <ol aria-label={t('steps')} className="grid gap-0">
        {row.history.map((step, index) => (
          <li
            key={index}
            className="relative grid grid-cols-[1rem_minmax(0,1fr)] gap-3 pb-3 last:pb-0"
          >
            <span aria-hidden className="relative">
              <span className="absolute top-1.5 left-1 size-2 rounded-full bg-primary" />
              {index < row.history.length - 1 ? (
                <span className="absolute top-4 -bottom-2 left-[0.4375rem] w-px bg-line" />
              ) : null}
            </span>
            <span className="text-label">
              <span className="font-medium">{t(`step_${step.kind}`)}</span>
              <span className="text-ink-muted"> · {dates.date(step.on)}</span>
            </span>
          </li>
        ))}
      </ol>
    </li>
  );
}
