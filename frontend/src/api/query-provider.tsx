'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toProblem } from './problem';
import { sessionEvents } from './session-events';

function reportSession(error: unknown) {
  const { code } = toProblem(error);
  if (code === 'session_expired') sessionEvents.emit('expired');
  if (code === 'context_changed') sessionEvents.emit('changed');
}

function createClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: reportSession }),
    mutationCache: new MutationCache({ onError: reportSession }),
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
