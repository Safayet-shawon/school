import { asCellText } from './cell-text';

type Cell = string | number;

const quote = (value: Cell) => {
  // A number is no text somebody typed. It stays one, so that a sheet can still add it up.
  const text = typeof value === 'number' ? String(value) : asCellText(value);
  return `"${text.replaceAll('"', '""')}"`;
};

export const csvOf = (rows: readonly (readonly Cell[])[]) =>
  rows.map((cells) => cells.map(quote).join(',')).join('\r\n');

export function saveTextFile(name: string, content: string) {
  // The mark at the start tells Excel the file is UTF-8, which Bengali needs.
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
