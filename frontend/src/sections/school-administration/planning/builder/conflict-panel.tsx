'use client';

import { ArrowRight, CircleCheck, OctagonAlert, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ScheduleConflict } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { cn } from '@/design-system/lib/cn';
import { useConflictText } from './use-conflict-text';

interface ConflictListProps {
  conflicts: readonly ScheduleConflict[];
  /** Leads to the lesson the conflict is about. */
  onShow?: (conflict: ScheduleConflict) => void;
}

const groups = [
  { severity: 'blocking', icon: OctagonAlert, tone: 'text-danger' },
  { severity: 'warning', icon: TriangleAlert, tone: 'text-warning' },
] as const;

/** What stops a publication, then what is only worth a look. The two are never mixed. */
export function ConflictList({ conflicts, onShow }: ConflictListProps) {
  const t = useTranslations('Planning.conflicts');
  const textOf = useConflictText();
  if (conflicts.length === 0) {
    return (
      <p className="flex items-start gap-2.5 px-4 pb-5 font-medium md:px-5">
        <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        {t('none')}
      </p>
    );
  }
  return (
    <div className="grid gap-4 pb-2">
      {groups.map(({ severity, icon: Icon, tone }) => {
        const own = conflicts.filter((item) => item.severity === severity);
        if (own.length === 0) return null;
        return (
          <section key={severity} aria-labelledby={`conflicts-${severity}`}>
            <h3
              id={`conflicts-${severity}`}
              className={cn('flex items-center gap-2 px-4 font-semibold md:px-5', tone)}
            >
              <Icon className="size-4.5 shrink-0" aria-hidden />
              {t(severity, { count: own.length })}
            </h3>
            <p className="px-4 pb-1 text-caption text-ink-muted md:px-5">{t(`${severity}Hint`)}</p>
            <ul className="divide-y divide-line border-t border-line">
              {own.map((conflict) => {
                const { text, where } = textOf(conflict);
                return (
                  <li key={conflict.id} className="px-4 py-3 md:px-5">
                    <p className="text-label break-words">{text}</p>
                    {where ? (
                      <p className="text-caption text-ink-muted tabular-nums">{where}</p>
                    ) : null}
                    {onShow && conflict.entryIds.length > 0 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-3 text-primary"
                        onClick={() => onShow(conflict)}
                        aria-label={`${t('show')}: ${where}`}
                      >
                        {t('show')}
                        <ArrowRight aria-hidden />
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
