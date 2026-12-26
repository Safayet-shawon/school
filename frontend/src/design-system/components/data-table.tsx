import type { Key, ReactNode } from 'react';
import { cn } from '../lib/cn';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'start' | 'end';
  /** "lead" heads the record on a phone; "action" spans its foot. */
  role?: 'lead' | 'action';
  className?: string;
}

interface DataTableProps<T> {
  caption: string;
  columns: readonly Column<T>[];
  rows: readonly T[];
  getKey: (row: T) => Key;
  className?: string;
  /** Every record at once, without pages. A phone then draws only the records near its screen. */
  long?: boolean;
}

/** A real table on wide screens; each row becomes a labelled record on phones. */
export function DataTable<T>({
  caption,
  columns,
  rows,
  getKey,
  className,
  long,
}: DataTableProps<T>) {
  return (
    <table role="table" className={cn('stack-table w-full border-collapse text-left', className)}>
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup">
        <tr role="row" className="border-b border-line">
          {columns.map((column) => (
            <th
              key={column.key}
              role="columnheader"
              scope="col"
              className={cn(
                'h-11 px-2 text-caption font-semibold text-ink-secondary first:pl-6 last:pr-6 lg:px-4 lg:first:pl-6 lg:last:pr-6',
                column.align === 'end' && 'text-right',
                column.className,
              )}
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => (
          <tr
            key={getKey(row)}
            role="row"
            className={cn(
              'border-b border-line px-4 py-4 transition-colors last:border-b-0 hover:bg-canvas md:px-0',
              long && 'max-md:[contain-intrinsic-size:auto_12rem] max-md:[content-visibility:auto]',
            )}
          >
            {columns.map((column) => (
              <td
                key={column.key}
                role="cell"
                data-label={column.role ? undefined : column.header}
                className={cn(
                  'py-1 align-middle md:px-2 md:py-3.5 md:first:pl-6 md:last:pr-6 lg:px-4 lg:first:pl-6 lg:last:pr-6',
                  column.role === 'action' && 'pt-3 md:pt-3.5',
                  column.align === 'end' && 'tabular-nums md:text-right',
                  column.className,
                )}
              >
                {column.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
