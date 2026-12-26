'use client';

import { Menu as MenuIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useNav } from './use-nav';

const itemStyles =
  'flex h-16 w-full flex-col items-center justify-center gap-1 text-caption font-medium text-ink-secondary focus-visible:-outline-offset-2 aria-[current=page]:font-semibold aria-[current=page]:text-primary data-active:font-semibold data-active:text-primary';

export function BottomNav({ onMore, menuOpen }: { onMore: () => void; menuOpen: boolean }) {
  const t = useTranslations('Shell');
  // Three pages fit next to "More", which lists the rest.
  const nav = useNav();
  const items = nav.find((group) => group.key === 'main')?.items ?? [];
  const elsewhere = nav.some((group) => group.current && group.key !== 'main');
  return (
    <nav
      aria-label={t('mainNav')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col">
        {items.map(({ key, href, icon: Icon, current }) => (
          <li key={key}>
            <Link href={href} aria-current={current ? 'page' : undefined} className={itemStyles}>
              <Icon className="size-5.5" strokeWidth={1.75} aria-hidden />
              {t(`nav_${key}`)}
            </Link>
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            data-active={elsewhere || undefined}
            onClick={onMore}
            className={itemStyles}
          >
            <MenuIcon className="size-5.5" strokeWidth={1.75} aria-hidden />
            {t('more')}
          </button>
        </li>
      </ul>
    </nav>
  );
}
