import 'server-only';
import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';

export interface ServerRead {
  queryKey: readonly unknown[];
  queryFn: () => Promise<unknown>;
}

/**
 * Sends records along with the page, so the first view needs no request from the
 * browser. A read that fails is left out, and the card then loads it itself and
 * shows its own error.
 */
export async function Prefetched({
  reads,
  children,
}: {
  /** A read that needs something the server could not get is left out as well. */
  reads: readonly (ServerRead | undefined)[];
  children: ReactNode;
}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await Promise.all(reads.map((read) => read && client.prefetchQuery(read)));
  return <HydrationBoundary state={dehydrate(client)}>{children}</HydrationBoundary>;
}
