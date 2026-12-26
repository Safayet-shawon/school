'use client';

import { ListFilter, SearchX, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { PageInfo } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { SearchInput } from '@/design-system/components/input';
import { Pagination } from '@/design-system/components/pagination';
import { Select, type SelectOption } from '@/design-system/components/select';
import { StateMessage } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';

export interface ListFilterDefinition {
  key: string;
  /** Says what is being filtered, for example "Shift". */
  label: string;
  /** The choice that shows everything. Left out when one value must always be chosen. */
  all?: string;
  options: readonly SelectOption[];
}

export type FilterValues = Record<string, string | undefined>;

const everything = '*';

interface ListToolbarProps {
  search?: { value: string; onChange: (value: string) => void; label: string };
  filters?: readonly ListFilterDefinition[];
  values: FilterValues;
  onChange: (key: string, value: string | undefined) => void;
  children?: ReactNode;
}

/** Search first, then filters. On a phone the filters wait behind one button. */
export function ListToolbar({
  search,
  filters = [],
  values,
  onChange,
  children,
}: ListToolbarProps) {
  const t = useTranslations('Admin.common');
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-4 py-3.5 md:px-6">
      {search ? (
        <SearchInput
          value={search.value}
          onValueChange={search.onChange}
          label={search.label}
          placeholder={search.label}
          clearLabel={t('clearSearch')}
          className="min-w-48 flex-1 lg:max-w-xs"
        />
      ) : null}
      {filters.length > 0 ? (
        <Button
          variant="secondary"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="h-12 sm:hidden"
        >
          <ListFilter aria-hidden />
          {t('filters')}
        </Button>
      ) : null}
      <div
        className={cn(
          'grid w-full gap-2.5 sm:flex sm:w-auto sm:flex-wrap',
          !open && 'max-sm:hidden',
        )}
      >
        {filters.map((filter) => (
          <Select
            key={filter.key}
            aria-label={filter.label}
            value={values[filter.key] ?? everything}
            onValueChange={(value) =>
              onChange(filter.key, value === everything ? undefined : value)
            }
            options={
              filter.all
                ? [{ value: everything, label: filter.all }, ...filter.options]
                : filter.options
            }
            className="sm:w-auto sm:min-w-40"
          />
        ))}
      </div>
      {children}
    </div>
  );
}

export function ListPagination({
  pageInfo,
  onPageChange,
}: {
  pageInfo: PageInfo;
  onPageChange: (page: number) => void;
}) {
  const common = useTranslations('Common');
  const format = useFormat();
  if (pageInfo.total <= pageInfo.pageSize) return null;
  return (
    <Pagination
      {...pageInfo}
      onPageChange={onPageChange}
      summary={(from, to, total) =>
        common('pageSummary', {
          from: format.number(from),
          to: format.number(to),
          total: format.number(total),
        })
      }
      labels={{
        nav: common('pagination'),
        previous: common('previous'),
        next: common('next'),
      }}
      className="border-t border-line px-4 py-3 md:px-6"
    />
  );
}

/** Tells "nothing exists yet" apart from "nothing matches", because the next step differs. */
export function EmptyList({
  filtered,
  onClear,
  icon,
  title,
  description,
  action,
}: {
  filtered: boolean;
  onClear: () => void;
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const t = useTranslations('Admin.common');
  if (filtered) {
    return (
      <StateMessage
        icon={SearchX}
        title={t('noMatch')}
        description={t('noMatchBody')}
        action={
          <Button variant="secondary" onClick={onClear}>
            {t('clearFilters')}
          </Button>
        }
      />
    );
  }
  return <StateMessage icon={icon} title={title} description={description} action={action} />;
}
