'use client';

import type { ExternalToast } from 'sonner';
import { lazy, Suspense, useEffect, useState } from 'react';

type Message = [text: string, options?: ExternalToast];

/** Long enough for the page itself to be ready on a slow phone. */
const LOAD_AFTER_MS = 4000;
const load = () => import('./toaster');
const Shown = lazy(load);

let ask = () => {};
let tellReady = () => {};
const ready = new Promise<void>((resolve) => (tellReady = resolve));

const say =
  (kind: 'success' | 'error' | 'info') =>
  (...message: Message) => {
    ask();
    // The list has to be on the page first, or the message would reach nobody.
    void ready.then(load).then(({ toast: now }) => now[kind](...message));
  };

/** Short messages at the edge of the screen. The first may come before their list has loaded. */
export const toast = { success: say('success'), error: say('error'), info: say('info') };

/** No page needs the list to be used, so its code comes after the page, or with a first message. */
export function Toaster(props: { label: string; closeLabel: string }) {
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    ask = () => setWanted(true);
    const timer = setTimeout(ask, LOAD_AFTER_MS);
    return () => {
      clearTimeout(timer);
      ask = () => {};
    };
  }, []);
  return wanted ? (
    <Suspense fallback={null}>
      <Shown {...props} onReady={tellReady} />
    </Suspense>
  ) : null;
}
