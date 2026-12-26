'use client';

import { useTranslations } from 'next-intl';
import type { ImportKind } from '@/api/types';
import { Select } from '@/design-system/components/select';
import { Alert } from '@/design-system/components/states';
import { importColumns, optionalColumns } from '@/platform/imports/columns';
import { missingColumns, type ImportFile, type Mapping } from './import-file';

const none = '-';

export function ColumnMatch({
  kind,
  file,
  mapping,
  onChange,
}: {
  kind: ImportKind;
  file: ImportFile;
  mapping: Mapping;
  onChange: (mapping: Mapping) => void;
}) {
  const t = useTranslations('Admin.imports');
  const common = useTranslations('Common');
  const used = new Set(Object.values(mapping));
  const ignored = file.headings.filter((heading, index) => heading && !used.has(index));
  return (
    <>
      <div>
        <h2 className="text-heading font-semibold">{t('step_map')}</h2>
        <p className="text-ink-secondary">
          {t('found', { file: file.name, count: file.rows.length })}. {t('mapBody')}
        </p>
      </div>
      {file.hadSecrets ? <Alert tone="danger" title={t('secret')} /> : null}
      <ul className="divide-y divide-line border-y border-line">
        {importColumns[kind].map((column) => {
          const index = mapping[column];
          return (
            <li
              key={column}
              className="grid items-center gap-x-6 gap-y-1.5 py-2.5 sm:grid-cols-[14rem_minmax(0,18rem)_1fr]"
            >
              <span className="font-medium">
                {t(`col_${column}`)}
                {optionalColumns.includes(column) ? (
                  <span className="ml-1.5 text-label font-normal text-ink-muted">
                    {common('optional')}
                  </span>
                ) : null}
              </span>
              <Select
                aria-label={`${t('theirs')}: ${t(`col_${column}`)}`}
                value={index === undefined ? none : String(index)}
                onValueChange={(value) => {
                  const next = { ...mapping };
                  if (value === none) delete next[column];
                  else next[column] = Number(value);
                  onChange(next);
                }}
                options={[
                  { value: none, label: t('notInFile') },
                  ...file.headings.map((heading, at) => ({
                    value: String(at),
                    label: heading || String(at + 1),
                  })),
                ]}
              />
              <span className="truncate text-label text-ink-muted">
                {index === undefined ? '' : `${t('example')}: ${file.rows[0]?.cells[index] ?? ''}`}
              </span>
            </li>
          );
        })}
      </ul>
      {missingColumns(kind, mapping).length > 0 ? (
        <Alert tone="warning" title={t('missing')} />
      ) : null}
      {ignored.length > 0 ? (
        <p className="text-label text-ink-muted">{t('ignored', { names: ignored.join(', ') })}</p>
      ) : null}
    </>
  );
}
