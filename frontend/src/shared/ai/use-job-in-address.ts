'use client';

import { useSearchParams } from 'next/navigation';

/** The job a page follows stands in its address, so a reload finds the same work again. */
export function useJobInAddress() {
  const jobId = useSearchParams().get('job');
  const set = (id: string | null) => {
    const address = new URL(window.location.href);
    if (id) address.searchParams.set('job', id);
    else address.searchParams.delete('job');
    window.history.replaceState(null, '', address);
  };
  return [jobId, set] as const;
}
