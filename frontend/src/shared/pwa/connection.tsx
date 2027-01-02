'use client';

import { WifiOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useSyncExternalStore } from 'react';

function subscribe(changed: () => void) {
  window.addEventListener('online', changed);
  window.addEventListener('offline', changed);
  return () => {
    window.removeEventListener('online', changed);
    window.removeEventListener('offline', changed);
  };
}

/**
 * Says when the device has no connection, and lets the browser install the app. The service worker
 * keeps nothing but the page that says the same; public/sw.js explains why.
 */
export function Connection() {
  const t = useTranslations('Connection');
  const offline = useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  );

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    // Without it everything works as before, so a browser that refuses needs no message.
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }, []);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-20 z-60 flex justify-center md:bottom-4 print:hidden"
    >
      {offline ? (
        <p className="shadow-lg flex items-center gap-3 rounded-control bg-ink px-4 py-3 text-label font-medium text-white">
          <WifiOff className="size-5 shrink-0" aria-hidden />
          {t('offline')}
        </p>
      ) : null}
    </div>
  );
}
