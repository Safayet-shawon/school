'use client';

import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { GradeBand } from '@/api/types';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';
import { bandIssues } from '@/platform/policies/rules';

const usable = (band: GradeBand) =>
  Number.isFinite(band.from) &&
  Number.isFinite(band.to) &&
  band.from <= band.to &&
  band.from >= 0 &&
  band.to <= 100;

/** All marks from 0 to 100 as one bar. A hole in the bar is a mark without a grade. */
export function GradeScale({
  bands,
  passPercent,
}: {
  bands: readonly GradeBand[];
  passPercent: number;
}) {
  const format = useFormat();
  const sorted = bands.filter(usable).sort((a, b) => a.from - b.from);
  return (
    <div aria-hidden>
      <div className="relative h-11 overflow-hidden rounded-control bg-danger-soft">
        {sorted.map((band, index) => (
          <span
            key={index}
            className={cn(
              'absolute inset-y-0 grid place-items-center border-r-2 border-surface text-label font-semibold',
              band.from >= passPercent ? 'bg-primary text-white' : 'bg-line text-ink',
            )}
            style={{
              left: `${(band.from / 101) * 100}%`,
              width: `${((band.to - band.from + 1) / 101) * 100}%`,
            }}
          >
            {band.grade}
          </span>
        ))}
      </div>
      <div className="relative mt-1 h-5 text-caption text-ink-muted">
        {sorted.map((band, index) => (
          <span key={index} className="absolute" style={{ left: `${(band.from / 101) * 100}%` }}>
            {format.number(band.from)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Says in words what the bar shows: which marks are missing or counted twice. */
export function ScaleCheck({ bands, maxPoint }: { bands: readonly GradeBand[]; maxPoint: number }) {
  const t = useTranslations('Admin.policies');
  const format = useFormat();
  const issues = bandIssues(bands, maxPoint);
  const number = (value: number) => (Number.isFinite(value) ? format.number(value) : '–');
  return (
    <div role="status" className="text-label font-medium">
      {issues.length === 0 ? (
        <p className="flex items-center gap-2 text-success">
          <CircleCheck className="size-4.5 shrink-0" aria-hidden />
          {t('fits')}
        </p>
      ) : (
        <ul className="grid gap-1 text-danger">
          {issues.map((issue) => (
            <li key={`${issue.code}-${issue.from}-${issue.to}`} className="flex items-center gap-2">
              <TriangleAlert className="size-4.5 shrink-0" aria-hidden />
              {t(`issue_${issue.code}`, { from: number(issue.from), to: number(issue.to) })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
