import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

type Options<Result> = Pick<UseMutationOptions<Result, Error, void>, 'onSuccess' | 'onError'>;

/**
 * A mutation that is called with a password or a code. React Query keeps what a mutation was
 * called with, for minutes after the answer, so this one is called with nothing. What was typed
 * is handed over once and not held afterwards.
 */
export function useCredentials<Secret, Result>(
  send: (secret: Secret) => Promise<Result>,
  options: Options<Result>,
) {
  const held = useRef<Secret | null>(null);
  const mutation = useMutation<Result, Error, void>({
    ...options,
    mutationFn: () => {
      const secret = held.current;
      held.current = null;
      if (secret === null) throw new Error('Nothing to send');
      return send(secret);
    },
    // Offline it would wait, and the password with it, until a connection comes back.
    networkMode: 'always',
    gcTime: 0,
  });
  const { mutate } = mutation;
  return {
    ...mutation,
    submit: (secret: Secret) => {
      held.current = secret;
      mutate();
    },
  };
}

/**
 * Empties the form once its page is left. Not earlier: a password manager reads the fields when
 * they disappear, and has nothing to offer to save if they were emptied before.
 */
export function useForgetOnLeave<Values extends FieldValues>(
  { reset }: UseFormReturn<Values>,
  empty: Values,
) {
  const blank = useRef(empty);
  useEffect(() => {
    const values = blank.current;
    return () => reset(values);
  }, [reset]);
}
