'use client';

import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Button } from '@/design-system/components/button';
import { useRouter } from '@/i18n/navigation';
import { endSession } from '@/platform/session/client';

export function useSignOut() {
  const router = useRouter();
  return useMutation({ mutationFn: endSession, onSettled: () => router.replace('/login') });
}

export function SignOutButton({ children }: { children: ReactNode }) {
  const signOut = useSignOut();
  return (
    <Button
      variant="secondary"
      size="lg"
      loading={signOut.isPending}
      onClick={() => signOut.mutate()}
    >
      {children}
    </Button>
  );
}
