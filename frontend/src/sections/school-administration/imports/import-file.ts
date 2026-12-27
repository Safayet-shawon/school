import type { ImportKind, ImportRow } from '@/api/types';
import {
  importColumns,
  looksSecret,
  maxImportFileName,
  maxImportRows,
  optionalColumns,
  type ImportColumn,
} from '@/platform/imports/columns';
import { parseCsv, toCsv } from '@/platform/imports/csv';

export interface ImportFile {
  name: string;
  headings: string[];
  rows: { line: number; cells: string[] }[];
  /** The file had a column that looked like passwords. Its values were dropped on reading. */
  hadSecrets: boolean;
}

/** For each column of the school, which column of the file it comes from. */
export type Mapping = Partial<Record<ImportColumn, number>>;

export type FileProblem = 'file_type' | 'file_name' | 'file_size' | 'file_empty' | 'too_many';

const mostBytes = 1024 * 1024;

/** Reads the file on this device. Nothing is sent anywhere until its rows are checked. */
export async function readImportFile(file: File): Promise<ImportFile | FileProblem> {
  if (!/\.csv$/i.test(file.name)) return 'file_type';
  if (file.name.length > maxImportFileName) return 'file_name';
  if (file.size > mostBytes) return 'file_size';
  const [head, ...rows] = parseCsv(await file.text());
  if (!head || rows.length === 0) return 'file_empty';
  if (rows.length > maxImportRows) return 'too_many';
  const kept = head.cells.map((heading) => !looksSecret(heading));
  const keep = (cells: string[]) => cells.filter((_, index) => kept[index] ?? true);
  return {
    name: file.name,
    headings: keep(head.cells),
    rows: rows.map(({ line, cells }) => ({ line, cells: keep(cells) })),
    hadSecrets: kept.includes(false),
  };
}

const plain = (heading: string) => heading.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '_');

/** Matches headings by name, in the form of the template or as the screen writes them. */
export function guessMapping(
  kind: ImportKind,
  headings: readonly string[],
  labelOf: (column: ImportColumn) => string,
): Mapping {
  const mapping: Mapping = {};
  for (const column of importColumns[kind]) {
    const index = headings.findIndex((heading) =>
      [column, plain(labelOf(column))].includes(plain(heading)),
    );
    if (index >= 0) mapping[column] = index;
  }
  return mapping;
}

export const missingColumns = (kind: ImportKind, mapping: Mapping) =>
  importColumns[kind].filter(
    (column) => mapping[column] === undefined && !optionalColumns.includes(column),
  );

export const rowsFor = (kind: ImportKind, file: ImportFile, mapping: Mapping): ImportRow[] =>
  file.rows.map(({ line, cells }) => ({
    line,
    values: Object.fromEntries(
      importColumns[kind].flatMap((column) => {
        const index = mapping[column];
        return index === undefined ? [] : [[column, cells[index] ?? '']];
      }),
    ),
  }));

export function download(name: string, rows: readonly (readonly string[])[]) {
  const address = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  URL.revokeObjectURL(address);
}
