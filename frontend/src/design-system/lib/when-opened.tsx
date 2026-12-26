'use client';

import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';

/** Long enough for the page itself to finish loading on a slow phone. */
const PRELOAD_AFTER_MS = 4000;

/**
 * Keeps a dialog's code out of the first load. It is fetched when the dialog
 * opens, or quietly beforehand, so it is usually there by the first press.
 */
export function whenOpened<P extends { open: boolean }>(load: () => Promise<ComponentType<P>>) {
  const Dialog = lazy(() => load().then((component) => ({ default: component })));
  return function WhenOpened(props: P) {
    const [opened, setOpened] = useState(props.open);
    if (props.open && !opened) setOpened(true);
    useEffect(() => {
      // A failed early fetch is not an error: opening the dialog tries again.
      const timer = setTimeout(() => load().catch(() => undefined), PRELOAD_AFTER_MS);
      return () => clearTimeout(timer);
    }, []);
    return opened ? (
      <Suspense fallback={null}>
        <Dialog {...props} />
      </Suspense>
    ) : null;
  };
}
