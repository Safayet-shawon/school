'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { queryFromAddress, type AddressKey } from './first-view';
import { useSettled } from './use-settled';

/** Changes the address without loading the page again or adding a step to "back". */
function setAddress(change: Record<string, string | undefined>) {
  const address = new URL(window.location.href);
  for (const [key, value] of Object.entries(change)) {
    if (value) address.searchParams.set(key, value);
    else address.searchParams.delete(key);
  }
  if (address.href !== window.location.href) {
    // Next adds its own state. Handing that state back would hide the change from it.
    window.history.replaceState(null, '', address);
  }
}

/**
 * A list whose search, filters, order and page live in the address. Opening a
 * record and coming back, reloading, or sending the link keeps all of them.
 */
export function useUrlList(keys: readonly AddressKey[]) {
  const params = useSearchParams();
  const asked = params.get('q') ?? '';
  const [search, setSearch] = useState(asked);
  const settled = useSettled(search.trim());
  useEffect(() => {
    if (settled !== (new URL(window.location.href).searchParams.get('q') ?? '')) {
      setAddress({ q: settled, page: undefined });
    }
  }, [settled]);

  const query = queryFromAddress((key) => params.get(key), keys);
  const values = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? undefined]));
  return {
    values,
    search,
    setSearch,
    query,
    filtered: asked !== '' || keys.some((key) => key !== 'sort' && values[key]),
    setPage: (page: number) => setAddress({ page: page > 1 ? String(page) : undefined }),
    setValue: (key: string, value: string | undefined) =>
      setAddress({ [key]: value, page: undefined }),
    clear: () => {
      setSearch('');
      setAddress({
        q: undefined,
        page: undefined,
        ...Object.fromEntries(keys.map((key) => [key, undefined])),
      });
    },
  };
}
