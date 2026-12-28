'use client';

import { useTranslations } from 'next-intl';
import type { OwnRecord } from '@/api/types';
import { Avatar } from '@/design-system/components/avatar';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { usePlaceText } from '@/shared/student-records/use-place-text';

/**
 * One large button for each child, with name and class. The list comes from the verified links,
 * so a child whose link ended is not offered.
 */
export function ChildChoice({
  childRows,
  studentId,
  hrefOf,
}: {
  childRows: readonly OwnRecord[];
  studentId: string;
  hrefOf: (id: string) => string;
}) {
  const t = useTranslations('Portal.children');
  const own = useTranslations('Own');
  const localized = useLocalized();
  const place = usePlaceText();
  if (childRows.length < 2) return null;
  return (
    <nav aria-label={t('choose')} className="mb-4 print:hidden">
      <ul className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
        {childRows.map((child) => {
          const name = localized(child.name);
          const chosen = child.id === studentId;
          return (
            <li key={child.id}>
              <Link
                href={hrefOf(child.id)}
                aria-current={chosen ? 'true' : undefined}
                className={cn(
                  'flex min-h-14 items-center gap-3 rounded-control border bg-surface py-2 pr-4 pl-3 transition-colors sm:min-w-60',
                  chosen
                    ? 'border-primary bg-primary-soft'
                    : 'border-line hover:border-primary-line hover:bg-canvas',
                )}
              >
                <Avatar name={name} size="sm" />
                <span className="min-w-0">
                  <span className="block font-semibold">{name}</span>
                  <span className="block text-caption text-ink-secondary">
                    {child.enrollment ? place.class(child.enrollment.placement) : own('none')}
                  </span>
                </span>
                {chosen ? <span className="sr-only">{t('chosen')}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
