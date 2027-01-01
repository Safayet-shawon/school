'use client';

import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useLocalized } from '@/i18n/localized';
import { Emblem } from '@/platform/tenancy/emblem';
import { useWorkspace } from '@/platform/workspace-context';
import { AccountMenu } from './account-menu';
import { LanguageSwitch } from './language-switch';
import { NotificationCenter } from './notification-center';

const DemoPanel =
  process.env.NEXT_PUBLIC_DEMO_TOOLS === 'true'
    ? dynamic(() => import('../demo-tools/demo-panel').then((module) => module.DemoPanel))
    : null;

const SearchDialog = dynamic(() => import('./search-dialog').then((module) => module.SearchDialog));

export function TopBar() {
  const t = useTranslations('Shell');
  const names = useTranslations('WorkspaceNames');
  const localized = useLocalized();
  const { institution, session, workspace } = useWorkspace();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoaded, setSearchLoaded] = useState(false);

  const openSearch = () => {
    setSearchLoaded(true);
    setSearchOpen(true);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setSearchLoaded(true);
      setSearchOpen((open) => !open);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-0.5 border-b border-line bg-surface pr-2 pl-4 md:h-18 md:gap-2 md:px-6 xl:px-8 print:hidden">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 md:hidden">
        <Emblem emblem={institution.emblem} height={36} className="h-9 w-auto shrink-0" />
        <span className="min-w-0">
          {/* Two lines for a long name. The bar keeps its height: other parts stick right below it. */}
          <span className="line-clamp-2 text-label leading-4.5 font-semibold wrap-anywhere bn:leading-5">
            {localized(institution.shortName)}
          </span>
          <span className="block truncate text-caption leading-4 text-ink-secondary">
            {names(workspace.slug)}
          </span>
        </span>
      </div>

      <button
        type="button"
        onClick={openSearch}
        aria-keyshortcuts="Control+K Meta+K"
        className="grid size-11 shrink-0 place-items-center rounded-control text-ink-secondary transition-colors hover:border-primary-line md:mr-auto md:flex md:h-10 md:w-full md:max-w-88 md:shrink md:justify-between md:border md:border-line md:bg-canvas md:px-3.5"
      >
        <span className="flex items-center gap-2.5">
          <Search className="size-5 md:size-4.5" aria-hidden />
          <span className="sr-only md:not-sr-only">
            <span className="block truncate text-label">{t('searchPlaceholder')}</span>
          </span>
        </span>
        <kbd
          aria-hidden
          className="hidden rounded-xs border border-line bg-surface px-1.5 font-sans text-caption text-ink-muted lg:block"
        >
          Ctrl K
        </kbd>
      </button>

      {DemoPanel ? <DemoPanel /> : null}
      <LanguageSwitch className="hidden md:inline-flex" />
      {session.membership ? <NotificationCenter /> : null}
      <div className="hidden md:block">
        <AccountMenu />
      </div>
      {searchLoaded ? <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} /> : null}
    </header>
  );
}
