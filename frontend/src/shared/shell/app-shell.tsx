'use client';

import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { sessionEvents } from '@/api/session-events';
import { rememberSidebar } from '@/config/preferences';
import { usePathname, useRouter } from '@/i18n/navigation';
import { BottomNav } from './bottom-nav';
import { MenuDrawer } from './menu-drawer';
import { SectionNav } from './section-nav';
import { Sidebar, SidebarPlace } from './sidebar';
import { TopBar } from './top-bar';

interface AppShellProps {
  initiallyCollapsed: boolean;
  children: ReactNode;
}

export function AppShell({ initiallyCollapsed, children }: AppShellProps) {
  const common = useTranslations('Common');
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(
    () =>
      sessionEvents.listen((event) => {
        if (event === 'expired') router.replace('/session-expired');
        // Rights were given or taken away: the server draws the page with the new ones.
        else if (event === 'access') router.refresh();
        // Another tab changed the person or the school, so this page is drawn again from the start.
        else window.location.reload();
      }),
    [router],
  );

  const toggle = () => {
    rememberSidebar(!collapsed);
    setCollapsed(!collapsed);
  };

  return (
    <div
      data-collapsed={collapsed}
      className="group/shell min-h-dvh transition-[grid-template-columns] duration-(--dur-slow) ease-out md:grid md:grid-cols-[6rem_minmax(0,1fr)] lg:data-[collapsed=false]:grid-cols-[16.5rem_minmax(0,1fr)] print:block!"
    >
      <a
        href="#main"
        className="fixed top-2 left-2 z-70 -translate-y-20 rounded-control bg-primary px-4 py-2.5 font-semibold text-white focus:translate-y-0 print:hidden"
      >
        {common('skipToContent')}
      </a>
      {/*
       * A part of its own for React, so the page is ready first. A phone never shows this one. It
       * can arrive after the page, so its place is held, and both columns are named: without
       * that the page would stand in the narrow column of the menu until then.
       */}
      <Suspense fallback={<SidebarPlace />}>
        <Sidebar collapsed={collapsed} onToggle={toggle} />
      </Suspense>
      <div className="flex min-w-0 flex-col md:col-start-2 md:row-start-1">
        <TopBar />
        <main
          id="main"
          tabIndex={-1}
          className="flex-1 px-4 pt-5 pb-28 outline-none md:px-6 md:pb-12 xl:px-8"
        >
          <SectionNav />
          <div key={pathname} className="page-body mx-auto max-w-360 animate-page-in">
            {children}
          </div>
        </main>
      </div>
      <BottomNav onMore={() => setMenuOpen(true)} menuOpen={menuOpen} />
      <MenuDrawer open={menuOpen} onOpenChange={setMenuOpen} />
    </div>
  );
}
