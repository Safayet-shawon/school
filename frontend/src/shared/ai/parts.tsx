'use client';

import { FlaskConical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type {
  AiDraftStatus,
  AiDraftVersion,
  AiFigure,
  AiJobStatus,
  AiSource,
  LocalizedText,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Alert } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { useMoment } from '@/shared/records/use-moment';
import { AiStep } from './step';

/** Stands on every page of the workspace, so that nobody takes an example for a real model. */
export function DemoNotice({ rules = false }: { rules?: boolean }) {
  const t = useTranslations('Ai.demo');
  return (
    <p className="mb-4 flex items-start gap-2 rounded-control bg-sunken px-3 py-2 text-label text-ink-secondary print:hidden">
      <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        <strong className="font-semibold text-ink">{t('title')}</strong>{' '}
        {t(rules ? 'rules' : 'body')}
      </span>
    </p>
  );
}

/** The words every draft carries until a person has taken it over. */
export function DraftLabel({ className }: { className?: string }) {
  const t = useTranslations('Ai');
  return <Alert tone="warning" title={t('draftLabel')} className={className} />;
}

const jobTones: Record<AiJobStatus, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  queued: 'info',
  processing: 'info',
  completed: 'success',
  failed: 'danger',
  timed_out: 'danger',
  cancelled: 'neutral',
  limit_reached: 'warning',
};
export function JobBadge({ status }: { status: AiJobStatus }) {
  const t = useTranslations('Ai.jobStatus');
  return <Badge tone={jobTones[status]}>{t(status)}</Badge>;
}

const draftTones: Record<AiDraftStatus, 'neutral' | 'info' | 'success' | 'warning'> = {
  draft: 'warning',
  reviewed: 'info',
  handed_over: 'success',
  published: 'success',
  discarded: 'neutral',
};
export function DraftBadge({ status }: { status: AiDraftStatus }) {
  const t = useTranslations('Ai.draftStatus');
  return <Badge tone={draftTones[status]}>{t(status)}</Badge>;
}

export function useFigure() {
  const format = useFormat();
  const t = useTranslations('Ai');
  return ({ value, unit }: Pick<AiFigure, 'value' | 'unit'>) => {
    if (value === null) return t('noValue');
    const number = format.number(value, {
      maximumFractionDigits: unit === 'gpa' ? 2 : 1,
      ...(unit === 'gpa' ? { minimumFractionDigits: 2 } : {}),
    });
    return unit === 'percent' ? `${number}%` : number;
  };
}

export function Figures({ figures }: { figures: readonly AiFigure[] }) {
  const localized = useLocalized();
  const words = useFigure();
  if (figures.length === 0) return null;
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-5 gap-y-3">
      {figures.map((figure, index) => (
        <div key={index} className="flex flex-col-reverse justify-end">
          <dt className="text-label text-ink-secondary">{localized(figure.label)}</dt>
          <dd className="text-heading font-semibold tabular-nums">{words(figure)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Which records a statement rests on. Without them it would only be a claim. */
export function Sources({ sources }: { sources: readonly AiSource[] }) {
  const t = useTranslations('Ai');
  const localized = useLocalized();
  const dates = useDates();
  if (sources.length === 0) return null;
  return (
    <div className="text-label text-ink-secondary">
      <p className="font-semibold">{t('sources')}</p>
      <ul className="mt-0.5 grid gap-0.5">
        {sources.map((source, index) => (
          <li key={index}>
            {t('source', { name: localized(source.label), count: source.count })}
            {source.from && source.to ? ` · ${dates.range(source.from, source.to)}` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Bars with their names and numbers beside them, so that the length is never the only sign. */
export function Bars({
  label,
  rows,
  unit,
}: {
  label: string;
  rows: readonly { label: LocalizedText; value: number }[];
  unit: AiFigure['unit'];
}) {
  const localized = useLocalized();
  const words = useFigure();
  const most = unit === 'percent' ? 100 : Math.max(1, ...rows.map(({ value }) => value));
  return (
    <ul aria-label={label} className="grid gap-2.5">
      {rows.map((row, index) => (
        <li
          key={index}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-label sm:grid-cols-[minmax(7rem,12rem)_minmax(0,1fr)_3.5rem] sm:items-center"
        >
          <span>{localized(row.label)}</span>
          <span
            aria-hidden
            className="h-2 overflow-hidden rounded-full bg-sunken max-sm:order-3 max-sm:col-span-2"
          >
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${Math.max(0, Math.min(100, (row.value / most) * 100))}%` }}
            />
          </span>
          <span className="text-right font-semibold tabular-nums">
            {words({ value: row.value, unit })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Every state the draft was in. Going back adds a new one, so nothing is ever lost. */
export function Versions({
  versions,
  canRestore,
  restore,
}: {
  versions: readonly AiDraftVersion[];
  canRestore: boolean;
  restore: (number: number, submissionKey: string) => Promise<unknown>;
}) {
  const t = useTranslations('Ai.versions');
  const format = useFormat();
  const moment = useMoment();
  return (
    <ol className="divide-y divide-line">
      {versions.map((version, index) => {
        const number = format.number(version.number);
        return (
          <li
            key={version.number}
            className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 md:px-6"
          >
            <div>
              <p className="font-semibold">{t('name', { number })}</p>
              <p className="text-label text-ink-secondary">
                {t(`reason.${version.reason}`)} · {moment(version.at)}
              </p>
            </div>
            {index === 0 ? (
              <Badge>{t('current')}</Badge>
            ) : canRestore ? (
              <AiStep
                label={t('restore')}
                about={t('name', { number })}
                title={t('restoreTitle', { number })}
                description={t('restoreBody')}
                size="sm"
                variant="secondary"
                facts={['restore', versions[0]!.number, version.number]}
                send={(_, key) => restore(version.number, key)}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/** Two columns on a wide screen: the work, and what belongs to it. */
export function WithAside({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
      <div className="min-w-0">{children}</div>
      <aside className="grid min-w-0 gap-4">{aside}</aside>
    </div>
  );
}
