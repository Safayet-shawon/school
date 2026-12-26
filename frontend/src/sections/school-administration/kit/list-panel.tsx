'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import type { LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { PageInfo } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { QueryView } from '@/shared/shell/query-view';
import {
  EmptyList,
  ListPagination,
  ListToolbar,
  type FilterValues,
  type ListFilterDefinition,
} from './list-tools';
import { useSettled } from './use-settled';

/** What someone searched, filtered and paged to. Any new search starts at the first page. */
export function useList(start: FilterValues = {}) {
  const [values, setValues] = useState(start);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useSettled(search.trim());
  return {
    values,
    search,
    setPage,
    query: { ...values, page, ...(q ? { q } : {}) },
    filtered: q !== '' || Object.keys(values).some((key) => values[key] !== start[key]),
    setSearch: (value: string) => {
      setSearch(value);
      setPage(1);
    },
    setValue: (key: string, value: string | undefined) => {
      setValues((current) => ({ ...current, [key]: value }));
      setPage(1);
    },
    clear: () => {
      setSearch('');
      setValues(start);
      setPage(1);
    },
  };
}

/** What the panel needs to know, wherever a list keeps it: in the page or in the address. */
export type ListState = Omit<ReturnType<typeof useList>, 'query' | 'setPage'> & {
  setPage: (page: number) => void;
};

interface ListPanelProps<T> {
  title: string;
  /** Shown above the list when several lists share a page. */
  heading?: ReactNode;
  icon: LucideIcon;
  empty: string;
  emptyBody?: string;
  searchLabel?: string;
  filters?: readonly ListFilterDefinition[];
  list: ListState;
  query: UseQueryResult<{ items: T[]; pageInfo: PageInfo }>;
  action?: ReactNode;
  children: (items: T[]) => ReactNode;
  /** Forms and dialogs that belong to the list. */
  after?: ReactNode;
}

/** One searchable, filtered list with its loading, empty and error states. */
export function ListPanel<T>({
  title,
  heading,
  icon,
  empty,
  emptyBody,
  searchLabel,
  filters,
  list,
  query,
  action,
  children,
  after,
}: ListPanelProps<T>) {
  const common = useTranslations('Common');
  return (
    <Card aria-label={title}>
      {heading}
      <ListToolbar
        search={
          searchLabel
            ? { value: list.search, label: searchLabel, onChange: list.setSearch }
            : undefined
        }
        filters={filters}
        values={list.values}
        onChange={list.setValue}
        // An empty result offers the same thing where the list would be.
        onClear={list.filtered && query.data?.items.length ? list.clear : undefined}
      >
        {action}
      </ListToolbar>
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={icon}
              title={empty}
              description={emptyBody}
            />
          ) : (
            <div
              aria-busy={query.isPlaceholderData}
              className="transition-opacity duration-(--dur-base) aria-busy:opacity-60"
            >
              {children(data.items)}
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </div>
          )
        }
      </QueryView>
      {after}
    </Card>
  );
}
