'use client';

import { useSearchParams } from 'next/navigation';
import { resultQueryOf } from './query';

/** The version and the section of a result, kept in the address so that both can be linked to. */
export function useResultView() {
  const params = useSearchParams();
  const set = (key: string, value: string | undefined) => {
    const address = new URL(window.location.href);
    if (value) address.searchParams.set(key, value);
    else address.searchParams.delete(key);
    window.history.replaceState(null, '', address);
  };
  return {
    query: resultQueryOf(params.get('version'), params.get('sectionId')),
    setVersion: (version: string | undefined) => set('version', version),
    setSection: (sectionId: string | undefined) => set('sectionId', sectionId),
    address: params.toString(),
  };
}
