'use client';

import { ListFilter, SearchX, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDeferredValue, useId, useState, type ReactNode } from 'react';
import type { PageInfo } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { DateInput, SearchInput } from '@/design-system/components/input';
import { Pagination } from '@/design-system/components/pagination';
import { Select, type SelectOption } from '@/design-system/components/select';
import { StateMessage } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';

export interface ListFilterDefinition {
  key: string;
  /** Says what is being filtered, for example "Shift". */
  label: string;
  /** A list of choices, or a day to choose from the calendar. */
  kind?: 'choice' | 'day';
  /** The choice that shows everything. Left out when one value must always be chosen. */
  all?: string;
  options?: readonly SelectOption[];
  /** Used less often, so it waits behind the button on wide screens too. */
  later?: boolean;
}

export type FilterValues = Record<string, string | undefined>;

const everything = '*';

interface ListToolbarProps {
  search?: { value: string; onChange: (value: string) => void; label: string };
  filters?: readonly ListFilterDefinition[];
  values: FilterValues;
  onChange: (key: string, value: string | undefined) => void;
  /** Offered as soon as something is searched or filtered. */
  onClear?: () => void;
  children?: ReactNode;
}

/** Search first, then filters. On a phone the filters wait behind one button. */
export function ListToolbar({
  search,
  filters = [],
  values,
  onChange,
  onClear,
  children,
}: ListToolbarProps) {
  const t = useTranslations('Admin.common');
  const format = useFormat();
  const some = filters.some(({ later }) => later);
  // A link that filters by something out of sight opens with it in sight. The year always has
  // a value, so that alone is no reason.
  const [open, setOpen] = useState(() =>
    filters.some(({ key, later, all }) => later && all && values[key]),
  );
  // The button answers at once. On a slow phone the filters themselves take a moment longer.
  const shown = useDeferredValue(open);
  const used = filters.filter(({ key }) => key !== 'sort' && values[key]).length;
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
          className={cn('h-12', !some && 'sm:hidden')}
        >
          <ListFilter aria-hidden />
          {t('filters')}
          {used > 0 ? (
            <span className="rounded-full bg-primary-soft px-2 text-caption text-primary">
              {format.number(used)}
            </span>
          ) : null}
        </Button>
      ) : null}
      <div
        className={cn(
          'grid w-full gap-2.5 sm:flex sm:w-auto sm:flex-wrap',
          !shown && 'max-sm:hidden',
        )}
      >
        {(shown ? filters : filters.filter(({ later }) => !later)).map((filter) =>
          filter.kind === 'day' ? (
            <DayFilter
              key={filter.key}
              label={filter.label}
              value={values[filter.key] ?? ''}
              onChange={(value) => onChange(filter.key, value || undefined)}
            />
          ) : (
            <Select
              key={filter.key}
              aria-label={filter.label}
              value={values[filter.key] ?? everything}
              onValueChange={(value) =>
                onChange(filter.key, value === everything ? undefined : value)
              }
              options={
                filter.all
                  ? [{ value: everything, label: filter.all }, ...(filter.options ?? [])]
                  : (filter.options ?? [])
              }
              className="sm:w-auto sm:min-w-40"
            />
          ),
        )}
      </div>
      {onClear ? (
        <Button variant="ghost" onClick={onClear}>
          {t('clearFilters')}
        </Button>
      ) : null}
      {children}
    </div>
  );
}

/** The label stays in sight, because an empty date box does not say what it is for. */
function DayFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-label whitespace-nowrap text-ink-secondary max-sm:w-28">
        {label}
      </label>
      <DateInput
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="sm:w-40"
      />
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
