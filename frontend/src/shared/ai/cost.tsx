'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { AiUsage } from '@/api/types';
import { Alert } from '@/design-system/components/states';
import { useFormat } from '@/i18n/use-format';
import { useAiUsage } from './queries';

/** What the next press will use, and how much is left. The API decides, this only tells. */
export function Cost({
  of,
  times = 1,
  children,
}: {
  of: keyof AiUsage['costs'];
  times?: number;
  children?: ReactNode;
}) {
  const t = useTranslations('Ai.cost');
  const format = useFormat();
  const usage = useAiUsage().data;
  if (!usage) return children ? <p className="text-ink-secondary">{children}</p> : null;
  const credits = usage.costs[of] * times;
  const { remaining } = usage.personal;
  return (
    <Alert
      tone={credits > remaining ? 'warning' : 'info'}
      title={t('title', { credits: format.number(credits), remaining: format.number(remaining) })}
    >
      {credits > remaining ? t('notEnough') : children}
    </Alert>
  );
}
