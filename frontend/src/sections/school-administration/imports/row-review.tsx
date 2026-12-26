'use client';

import { CircleCheck, Copy, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ImportCheck, ImportKind, ImportPreview, ImportRow } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Segmented } from '@/design-system/components/tabs';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';
import { importColumns } from '@/platform/imports/columns';
import { ListPagination } from '../kit/list-tools';
import { useErrorText } from '../kit/use-error-text';

const looks = {
  valid: ['success', CircleCheck],
  duplicate: ['warning', Copy],
  invalid: ['danger', TriangleAlert],
} as const;

const pageSize = 20;

/** Every row as it was read, with each problem written in the cell that causes it. */
export function RowReview({
  rows,
  preview,
  kind,
}: {
  rows: readonly ImportRow[];
  preview: ImportPreview;
  kind: ImportKind;
}) {
  const t = useTranslations('Admin.imports');
  const format = useFormat();
  const { counts } = preview;
  const [show, setShow] = useState<'all' | 'problems'>(
    counts.valid < counts.total ? 'problems' : 'all',
  );
  const [page, setPage] = useState(1);
  const checks = new Map(preview.rows.map((row) => [row.line, row]));
  const listed = rows.filter((row) => show === 'all' || checks.get(row.line)?.result !== 'valid');
  const from = (page - 1) * pageSize;
  return (
    <>
      <h2 className="text-heading font-semibold">{t('step_review')}</h2>
      <dl className="grid grid-cols-3 divide-x divide-line rounded-card border border-line">
        {(['valid', 'duplicate', 'invalid'] as const).map((result) => {
          const [, Icon] = looks[result];
          return (
            <div key={result} className="px-3 py-3 sm:px-5">
              <dt className="flex items-center gap-1.5 text-label text-ink-secondary">
                <Icon className="size-4 shrink-0 max-sm:hidden" aria-hidden />
                {t(result === 'valid' ? 'ready' : result)}
              </dt>
              <dd className="text-title font-semibold tabular-nums">
                {format.number(counts[result])}
              </dd>
            </div>
          );
        })}
      </dl>
      <Segmented
        label={t('result')}
        value={show}
        onValueChange={(value) => {
          setShow(value);
          setPage(1);
        }}
        options={(['problems', 'all'] as const).map((value) => ({
          value,
          label: t(`show_${value}`),
        }))}
        className="justify-self-start"
      />
      <Rows rows={listed.slice(from, from + pageSize)} checks={checks} kind={kind} />
      <ListPagination pageInfo={{ page, pageSize, total: listed.length }} onPageChange={setPage} />
    </>
  );
}

function Rows({
  rows,
  checks,
  kind,
}: {
  rows: readonly ImportRow[];
  checks: ReadonlyMap<number, ImportCheck>;
  kind: ImportKind;
}) {
  const t = useTranslations('Admin.imports');
  const format = useFormat();
  const words = useErrorText();
  const columns = importColumns[kind].filter((column) =>
    rows.some((row) => row.values[column] !== undefined || problem(checks, row.line, column)),
  );
  if (rows.length === 0) return null;
  return (
    <div
      role="region"
      aria-label={t('step_review')}
      tabIndex={0}
      className="relative overflow-x-auto rounded-card border border-line"
    >
      <table className="w-full border-collapse text-left text-label">
        <caption className="sr-only">{t('step_review')}</caption>
        <thead>
          <tr className="border-b border-line text-caption text-ink-secondary">
            <th scope="col" className="px-3 py-2.5">
              {t('line')}
            </th>
            <th scope="col" className="px-3 py-2.5">
              {t('result')}
            </th>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-2.5 whitespace-nowrap">
                {t(`col_${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const result = checks.get(row.line)?.result ?? 'valid';
            const [tone, icon] = looks[result];
            return (
              <tr key={row.line} className="border-b border-line align-top last:border-b-0">
                <th scope="row" className="px-3 py-2.5 font-medium tabular-nums">
                  {format.number(row.line)}
                </th>
                <td className="px-3 py-2.5">
                  <Badge tone={tone} icon={icon}>
                    {t(`result_${result}`)}
                  </Badge>
                </td>
                {columns.map((column) => {
                  const code = problem(checks, row.line, column);
                  return (
                    <td key={column} className={cn('px-3 py-2.5', code && 'bg-danger-soft')}>
                      <span className="whitespace-nowrap">{row.values[column]}</span>
                      {code ? (
                        <span className="block min-w-40 text-caption font-medium text-danger">
                          {words(code)}
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const problem = (checks: ReadonlyMap<number, ImportCheck>, line: number, column: string) =>
  checks.get(line)?.problems.find((item) => item.column === column)?.code;
