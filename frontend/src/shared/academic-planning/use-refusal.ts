'use client';

import { useTranslations } from 'next-intl';
import { toProblem } from '@/api/problem';
import { useErrorText } from '@/shared/forms/use-error-text';

/** Says why a change was refused, as exactly as the API explained it. */
export function useRefusal(first?: Parameters<typeof useErrorText>[0]) {
  const problems = useTranslations('Problems');
  const words = useErrorText(first);
  return (error: unknown) => {
    if (!error) return null;
    const { code, fields } = toProblem(error);
    const reason = Object.entries(fields).find(([field]) => field !== 'count')?.[1];
    return (reason ? words(reason) : undefined) ?? problems(code);
  };
}
