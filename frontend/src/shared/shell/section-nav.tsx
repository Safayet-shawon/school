'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { Link } from '@/i18n/navigation';
import { useNav } from './use-nav';

/**
 * The pages of the open section, for screens where the sidebar has no room to
 * list them: phones, tablets and the narrow rail.
 */
export function SectionNav() {
  const t = useTranslations('Shell');
  const group = useNav().find((item) => item.current);
  const list = useRef<HTMLUListElement>(null);
  const current = group?.items.find((item) => item.current)?.key;

  useEffect(() => {
    const row = list.current;
    const link = row?.querySelector<HTMLElement>('[aria-current=page]');
    // Moves only the row itself. scrollIntoView would also move the page.
    if (row && link) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.clientWidth) / 2;
  }, [current]);

  if (!group || group.key === 'main' || group.items.length < 2) return null;
  return (
    <nav
      aria-label={t(`group_${group.key}`)}
      className="-mx-4 mb-5 border-b border-line md:-mx-6 lg:group-data-[collapsed=false]/shell:hidden xl:-mx-8 print:hidden"
    >
      <ul ref={list} className="relative flex gap-1 overflow-x-auto px-3 md:px-5 xl:px-7">
        {group.items.map(({ key, href, current: open }) => (
          <li key={key} className="shrink-0">
            <Link
              href={href}
              aria-current={open ? 'page' : undefined}
              className="relative flex h-11 items-center px-3 text-label font-semibold text-ink-secondary transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:scale-x-0 after:rounded-full after:bg-primary hover:text-ink focus-visible:-outline-offset-2 aria-[current=page]:text-primary aria-[current=page]:after:scale-x-100"
            >
              {t(`nav_${key}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
