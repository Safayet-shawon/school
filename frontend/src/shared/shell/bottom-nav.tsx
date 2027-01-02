'use client';

import { Menu as MenuIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { isEveryday } from '@/platform/navigation/nav-items';
import { useWorkspace } from '@/platform/workspace-context';
import { useNav } from './use-nav';

/**
 * With very large text the names no longer fit next to each other. The items then stand in two rows
 * and take the room they need. Measured in rem, so it follows the size of the text, not the screen.
 */
const itemStyles =
  'flex h-16 w-full @max-[19rem]:h-auto @max-[19rem]:px-1 @max-[19rem]:py-1 flex-col items-center justify-center gap-1 text-caption font-medium text-ink-secondary focus-visible:-outline-offset-2 aria-[current=page]:font-semibold aria-[current=page]:text-primary data-active:font-semibold data-active:text-primary';

/** Names that would not fit under an icon have a shorter one. */
const shortened = ['school_messages', 'approval_centre', 'communications'] as const;
const short = (key: string): key is (typeof shortened)[number] =>
  (shortened as readonly string[]).includes(key);

export function BottomNav({ onMore, menuOpen }: { onMore: () => void; menuOpen: boolean }) {
  const t = useTranslations('Shell');
  // Three pages fit next to "More", which lists the rest.
  const { workspace } = useWorkspace();
  const all = useNav().flatMap((group) =>
    group.items.map((item) => {
      const near = isEveryday(workspace, group.key, item.key);
      // A page next to this one is open, for example the history of attendance.
      const first = group.items.find(({ key }) => isEveryday(workspace, group.key, key));
      const beside =
        first?.key === item.key &&
        group.key !== 'main' &&
        group.current &&
        !group.items.some(({ key, current }) => current && isEveryday(workspace, group.key, key));
      return { ...item, near, beside };
    }),
  );
  const items = all.filter((item) => item.near);
  const elsewhere =
    all.some((item) => item.current && !item.near) && !items.some((item) => item.beside);
  return (
    <nav
      aria-label={t('mainNav')}
      className="@container fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col @max-[19rem]:flex @max-[19rem]:flex-wrap">
        {items.map(({ key, href, icon: Icon, current, beside }) => (
          <li key={key} className="@max-[19rem]:grow">
            <Link
              href={href}
              aria-current={current ? 'page' : undefined}
              data-active={beside || undefined}
              className={itemStyles}
            >
              <Icon className="size-5.5" strokeWidth={1.75} aria-hidden />
              {t(short(key) ? `short_${key}` : `nav_${key}`)}
            </Link>
          </li>
        ))}
        <li className="@max-[19rem]:grow">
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
