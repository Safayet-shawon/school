'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { useRouter } from '@/i18n/navigation';
import { usePathname, useParams } from 'next/navigation';

/** Asks before unsaved work is left behind, by a link or by closing the page. */
export function LeaveGuard({ active, onLeave }: { active: boolean; onLeave: () => void }) {
  const t = useTranslations('Admin.common');
  const router = useRouter();
  const path = usePathname();
  const { locale } = useParams<{ locale: string }>();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.origin !== window.location.origin) return;
      if (link.pathname === path && link.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      setTarget(link.pathname + link.search + link.hash);
    };
    window.addEventListener('beforeunload', ask);
    // Before the router sees the click.
    window.addEventListener('click', follow, true);
    return () => {
      window.removeEventListener('beforeunload', ask);
      window.removeEventListener('click', follow, true);
    };
  }, [active, path]);

  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={(open) => (open ? undefined : setTarget(null))}
      title={t('leaveTitle')}
      description={t('leaveBody')}
      confirmLabel={t('leave')}
      cancelLabel={t('stay')}
      tone="danger"
      onConfirm={() => {
        const next = target;
        setTarget(null);
        onLeave();
        // The router adds the language itself.
        if (next) router.push(next.replace(new RegExp(`^/${locale}(?=/|$)`), '') || '/');
      }}
    />
  );
}
