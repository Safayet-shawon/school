'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useScrollRow } from '@/design-system/lib/use-scroll-row';
import { Link, usePathname } from '@/i18n/navigation';
import { useHasModule } from '@/platform/workspace-context';
import { useChildren } from '@/shared/portal/queries';
import { AboutChild } from '@/shared/portal/who';
import { ChildChoice } from './child-choice';

const parts = [
  ['', 'profile'],
  ['/routine', 'routine'],
  ['/homework', 'homework'],
  ['/attendance', 'attendance'],
  ['/exams', 'exams', 'examinations'],
  ['/results', 'results', 'examinations'],
  ['/fees', 'fees', 'finance'],
  ['/reports', 'reports'],
  ['/school-reports', 'schoolReports'],
  ['/subjects', 'subjects'],
  ['/support', 'support'],
] as const;

/** Around every page about one child: which child it is, and the other pages about them. */
export function ChildFrame({ studentId, children }: { studentId: string; children: ReactNode }) {
  const t = useTranslations('Portal.children');
  const base = `/guardian/children/${studentId}`;
  const path = usePathname();
  const hasModule = useHasModule();
  const linked = useChildren().data;
  const rows = linked ?? [];
  // A child without a link in force gets no menu. The page below says that it is not available.
  const known = !linked || linked.some(({ id }) => id === studentId);
  const current = parts.findLast(([part]) => part && path.startsWith(base + part)) ?? parts[0];
  const shown = parts.filter(([, , module]) => !module || hasModule(module));
  const row = useScrollRow<HTMLUListElement>(known ? current : null);
  return (
    <>
      {/* The same page about the other child. A single result or card is left for its list. */}
      <ChildChoice
        childRows={rows}
        studentId={studentId}
        hrefOf={(id) => `/guardian/children/${id}${current[0]}`}
      />
      {known ? (
        <nav
          aria-label={t('pages')}
          className="-mx-4 mb-5 border-b border-line md:-mx-6 xl:-mx-8 print:hidden"
        >
          <ul
            ref={row}
            className="scroll-row relative flex gap-1 overflow-x-auto px-3 md:px-5 xl:px-7"
          >
            {shown.map(([part, key]) => (
              <li key={key} className="shrink-0">
                <Link
                  href={base + part}
                  aria-current={key === current[1] ? 'page' : undefined}
                  className="relative flex h-11 scroll-mx-10 items-center px-3 text-label font-semibold text-ink-secondary transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:scale-x-0 after:rounded-full after:bg-primary hover:text-ink focus-visible:-outline-offset-2 aria-[current=page]:text-primary aria-[current=page]:after:scale-x-100"
                >
                  {t(key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <AboutChild studentId={studentId}>{children}</AboutChild>
    </>
  );
}
