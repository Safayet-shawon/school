'use client';

import { Menu as MenuIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useNav } from './use-nav';

const itemStyles =
  'flex h-16 w-full flex-col items-center justify-center gap-1 text-caption font-medium text-ink-secondary focus-visible:-outline-offset-2 aria-[current=page]:font-semibold aria-[current=page]:text-primary';

export function BottomNav({ onMore, menuOpen }: { onMore: () => void; menuOpen: boolean }) {
  const t = useTranslations('Shell');
  const nav = useNav();
  return (
    <nav
      aria-label={t('mainNav')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col">
        {nav.map(({ key, href, icon: Icon, current }) => (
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
