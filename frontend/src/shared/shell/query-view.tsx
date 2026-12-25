'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { toProblem } from '@/api/problem';
import { Button } from '@/design-system/components/button';
import { StateMessage } from '@/design-system/components/states';

interface QueryViewProps<T> {
  query: UseQueryResult<T>;
  loading: ReactNode;
  /** Names what failed, for places without a heading of their own. */
  name?: string;
  children: (data: T) => ReactNode;
}

/** Loading, failure with a retry, or the data. Old data stays visible if a refresh fails. */
export function QueryView<T>({ query, loading, name, children }: QueryViewProps<T>) {
  const states = useTranslations('States');
  const problems = useTranslations('Problems');
  const common = useTranslations('Common');
  if (query.data !== undefined) return children(query.data);
  if (query.error) {
    return (
      <StateMessage
        role="alert"
        tone="danger"
        icon={TriangleAlert}
        title={name ? states('errorNamed', { name }) : states('errorTitle')}
        description={problems(toProblem(query.error).code)}
        action={
          <Button variant="secondary" loading={query.isFetching} onClick={() => query.refetch()}>
            {common('retry')}
          </Button>
        }
      />
    );
  }
  return loading;
}
