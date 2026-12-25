import { useSyncExternalStore } from 'react';

const never = () => () => {};

/**
 * False until the page's scripts are running. A form that holds a password
 * stays closed until then, because the browser would submit it by itself.
 */
export const useHydrated = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
