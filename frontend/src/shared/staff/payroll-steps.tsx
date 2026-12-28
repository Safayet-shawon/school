'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PayrollRunSummary } from '@/api/types';
import { cn } from '@/design-system/lib/cn';

const steps = ['prepare', 'review', 'approve', 'publish', 'pay'] as const;

const reached = ({ status, settlement }: PayrollRunSummary) =>
  settlement === 'paid' && status === 'published'
    ? 5
    : { draft: 0, returned: 0, submitted: 2, approved: 3, published: 4, reversed: 0, cancelled: 0 }[
        status
      ];

/** Where a payroll stands on its way. Three different people take it from one end to the other. */
export function PayrollSteps({ run }: { run: PayrollRunSummary }) {
  const t = useTranslations('Hr.steps');
  const now = reached(run);
  if (run.status === 'reversed' || run.status === 'cancelled') return null;
  return (
    <ol aria-label={t('label')} className="grid gap-x-2 gap-y-1.5 sm:grid-cols-5">
      {steps.map((step, index) => {
        // Preparing and reviewing happen in the same draft.
        const current = index === now || (now === 0 && index === 1);
        const done = index < now;
        return (
          <li
            key={step}
            aria-current={current ? 'step' : undefined}
            className={cn(
              'flex items-center gap-2.5 border-l-4 border-line py-1 pl-3 sm:block sm:border-t-4 sm:border-l-0 sm:pt-2 sm:pl-0',
              done && 'border-success',
              current && 'border-primary',
            )}
          >
            <span className="flex items-center gap-1.5 font-semibold">
              {done ? <Check className="size-4 text-success" aria-hidden /> : null}
              {t(step)}
              {done ? <span className="sr-only">, {t('done')}</span> : null}
            </span>
            <span className="text-label text-ink-secondary">{t(`${step}Who`)}</span>
          </li>
        );
      })}
    </ol>
  );
}
