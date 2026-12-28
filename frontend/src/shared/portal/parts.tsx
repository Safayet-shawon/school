'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { OwnSchoolDay } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { Link } from '@/i18n/navigation';
import { QueryView } from '../shell/query-view';
import { useSchoolDay } from './queries';

export function CardSkeleton({ rows = 4 }: { rows?: number }) {
  const common = useTranslations('Common');
  return (
    <Card>
      <SkeletonRows rows={rows} label={common('loading')} />
    </Card>
  );
}

/** Waits for the date of the school, which every view of a day or a week starts from. */
export function WithDay({
  children,
}: {
  children: (day: OwnSchoolDay, readAt: number) => ReactNode;
}) {
  const query = useSchoolDay();
  return (
    <QueryView query={query} loading={<CardSkeleton />}>
      {(day) => children(day, query.dataUpdatedAt)}
    </QueryView>
  );
}

/** "View all" beside a card's title. Its full name says all of what. */
export function MoreLink({ href, of }: { href: string; of: string }) {
  const common = useTranslations('Common');
  return (
    <Button asChild variant="ghost" size="sm" className="-mr-3">
      <Link href={href} aria-label={`${common('viewAll')}: ${of}`}>
        {common('viewAll')}
      </Link>
    </Button>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline print:hidden"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}

/** A quiet sentence inside a card, for when there is nothing to list. */
export function Quiet({ children }: { children: ReactNode }) {
  return (
    <p className="border-t border-line px-4 py-4 text-ink-secondary md:px-6 md:py-5">{children}</p>
  );
}

/**
 * One figure against the whole, in one colour. The number always stands beside it in words, so
 * the bar is hidden from screen readers. The mark shows what the school aims for.
 */
export function Bar({
  percent,
  target,
  className,
}: {
  percent: number;
  target?: number;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn('relative block h-2 rounded-full bg-sunken', className)}>
      <span
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        className="absolute inset-y-0 left-0 rounded-full bg-data-1"
      />
      {target ? (
        <span
          style={{ left: `calc(${target}% - 1px)` }}
          className="absolute -inset-y-1 w-0.5 rounded-full bg-ink"
        />
      ) : null}
    </span>
  );
}
