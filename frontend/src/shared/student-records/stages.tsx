'use client';

import { Check } from 'lucide-react';
import type { ApplicationStatus } from '@/api/types';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';

/** The way of an application. A refusal ends it before the enrollment. */
export const stages = ['sent', 'review', 'decision', 'enrollment'] as const;
/** The stage an application stands at. The ones before it are done. */
export const stageOf: Record<ApplicationStatus, number> = {
  submitted: 1,
  under_review: 1,
  needs_information: 1,
  assessment_pending: 1,
  waitlisted: 2,
  rejected: 3,
  accepted: 3,
  enrolled: 4,
};

export function Stages({
  label,
  names,
  at,
}: {
  label: string;
  names: readonly string[];
  at: number;
}) {
  const format = useFormat();
  return (
    <ol aria-label={label} className="grid sm:auto-cols-fr sm:grid-flow-col">
      {names.map((name, index) => (
        <li
          key={name}
          aria-current={index === at ? 'step' : undefined}
          className="relative flex gap-3 pb-5 last:pb-0 sm:flex-col sm:gap-2 sm:pb-0"
        >
          {index < names.length - 1 ? (
            <span
              aria-hidden
              className={cn(
                'absolute top-8 bottom-1 left-[0.8125rem] w-0.5 sm:top-[0.8125rem] sm:right-2 sm:bottom-auto sm:left-9 sm:h-0.5 sm:w-auto',
                index < at ? 'bg-primary' : 'bg-line',
              )}
            />
          ) : null}
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-full border text-label font-semibold',
              index < at && 'border-primary bg-primary text-white',
              index === at && 'border-primary bg-primary-soft text-primary',
              index > at && 'border-line-strong text-ink-muted',
            )}
          >
            {index < at ? <Check className="size-4" aria-hidden /> : format.number(index + 1)}
          </span>
          <span
            className={cn(
              'pt-0.5 sm:pt-0',
              index === at ? 'font-semibold' : index > at && 'text-ink-muted',
            )}
          >
            {name}
          </span>
        </li>
      ))}
    </ol>
  );
}
