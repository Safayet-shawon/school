'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { toProblem } from '@/api/problem';
import { Button } from '@/design-system/components/button';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { useRouter } from '@/i18n/navigation';
import { endSession } from '@/platform/session/client';

/** After this long without an answer the person is told not to walk away yet. */
const SLOW_AFTER_MS = 2000;

/**
 * Signs out, and leads to the sign-in page only once the server has ended the session. Until then
 * `notice` says that the person is still signed in. It has to be drawn by whoever uses this.
 */
export function useSignOut() {
  const t = useTranslations('Auth');
  const router = useRouter();
  const client = useQueryClient();
  const [slow, setSlow] = useState(false);
  const signOut = useMutation({
    mutationFn: endSession,
    // Without a connection it has to fail and say so, not wait in silence for a better one.
    networkMode: 'always',
    retry: (count, error) => toProblem(error).retryable && count < 1,
    onMutate: () => {
      // Whether or not the server answers, nothing that is not on the screen stays in memory.
      client.removeQueries({ type: 'inactive' });
      const mutations = client.getMutationCache();
      for (const mutation of mutations.getAll())
        if (mutation.state.status !== 'pending') mutations.remove(mutation);
    },
    onSuccess: () => {
      // An answer that is still on its way must not be kept. ForgetRecords removes the rest.
      void client.cancelQueries();
      router.replace('/login');
    },
  });
  const { isPending, isError, failureCount } = signOut;

  useEffect(() => {
    if (!isPending) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [isPending]);

  const notice = (
    <ConfirmDialog
      open={isError || (isPending && (slow || failureCount > 0))}
      onOpenChange={(open) => (open || isPending ? undefined : signOut.reset())}
      title={t('stillSignedInTitle')}
      description={t(isError ? 'signOutFailed' : 'signOutWaiting')}
      confirmLabel={t('signOutRetry')}
      cancelLabel={t('staySignedIn')}
      loading={isPending}
      onConfirm={() => signOut.mutate()}
    />
  );
  return { signOut: () => signOut.mutate(), isPending, notice };
}

export function SignOutButton({ children }: { children: ReactNode }) {
  const { signOut, isPending, notice } = useSignOut();
  return (
    <>
      <Button variant="secondary" size="lg" loading={isPending} onClick={signOut}>
        {children}
      </Button>
      {notice}
    </>
  );
}
