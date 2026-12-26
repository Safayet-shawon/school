'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { SearchX, TriangleAlert } from 'lucide-react';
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
  /** True when this is the whole page, so that a page without its record still has a heading. */
  page?: boolean;
  children: (data: T) => ReactNode;
}

/**
 * Loading, failure with a retry, or the data. Old data stays visible if a refresh
 * fails, unless the answer is that this person may not see it, or not any more.
 */
export function QueryView<T>({ query, loading, name, page, children }: QueryViewProps<T>) {
  const states = useTranslations('States');
  const problems = useTranslations('Problems');
  const common = useTranslations('Common');
  const code = query.error ? toProblem(query.error).code : null;
  if (code === 'not_found' || (code === 'forbidden' && query.data !== undefined)) {
    return (
      <StateMessage
        role="alert"
        icon={SearchX}
        heading={page}
        title={states('goneTitle')}
        description={states('goneBody')}
      />
    );
  }
  if (query.data !== undefined) return children(query.data);
  if (code) {
    return (
      <StateMessage
        role="alert"
        tone="danger"
        icon={TriangleAlert}
        title={name ? states('errorNamed', { name }) : states('errorTitle')}
        heading={page}
        description={problems(code)}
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
