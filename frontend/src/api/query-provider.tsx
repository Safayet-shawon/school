'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toProblem } from './problem';
import { sessionEvents } from './session-events';

function reportExpiry(error: unknown) {
  if (toProblem(error).code === 'session_expired') sessionEvents.expired();
}

function createClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: reportExpiry }),
    mutationCache: new MutationCache({ onError: reportExpiry }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, error) => toProblem(error).retryable && count < 1,
      },
    },
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
