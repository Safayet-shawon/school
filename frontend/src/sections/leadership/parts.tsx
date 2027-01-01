'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { LeadershipMetric, LeadershipUnit, LocalizedText } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { Figure } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { useMoment } from '@/shared/records/use-moment';

export function LoadingCard({ rows = 6 }: { rows?: number }) {
  const common = useTranslations('Common');
  return (
    <Card>
      <SkeletonRows rows={rows} label={common('loading')} />
    </Card>
  );
}

/** A figure in the reader's digits. Nothing recorded is said in words and never shown as zero. */
export function useAmount() {
  const t = useTranslations('Leadership.common');
  const format = useFormat();
  const money = useMoney();
  return (value: number | null, unit: LeadershipUnit) => {
    if (value === null) return t('noRecord');
    if (unit === 'money') return money(value);
    if (unit === 'percent') {
      return format.number(value / 100, { style: 'percent', maximumFractionDigits: 1 });
    }
    return unit === 'score'
      ? format.number(value, { maximumFractionDigits: 2 })
      : format.number(value);
  };
}

export function MetricFigure({ metric, href }: { metric: LeadershipMetric; href?: string }) {
  const t = useTranslations('Leadership');
  const amount = useAmount();
  const { key, unit, value, before, attention } = metric;
  return (
    <Figure
      label={t(`measures.${key}`)}
      value={amount(value, unit)}
      href={href}
      tone={attention ? 'danger' : undefined}
      hint={
        value !== null && before !== null
          ? t('common.before', { value: amount(before, unit) })
          : undefined
      }
    />
  );
}

/** Who did what and when, the first step on top. */
export function Timeline({
  label,
  steps,
}: {
  label: string;
  steps: readonly { at: string; by: LocalizedText; what: ReactNode; note: string }[];
}) {
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <ol aria-label={label}>
      {steps.map((step, index) => (
        <li key={index} className="relative flex gap-3 pb-4 last:pb-0">
          {index < steps.length - 1 ? (
            <span className="absolute top-4 bottom-0 left-[5px] w-0.5 bg-line" aria-hidden />
          ) : null}
          <span className="mt-1.5 size-3 shrink-0 rounded-full bg-primary" aria-hidden />
          <div className="min-w-0 wrap-anywhere">
            <p className="font-semibold">{step.what}</p>
            {step.note ? <p className="text-label whitespace-pre-line">{step.note}</p> : null}
            <p className="text-label text-ink-secondary">
              {moment(step.at)} · {localized(step.by)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
