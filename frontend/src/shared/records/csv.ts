type Cell = string | number;

const quote = (value: Cell) => {
  const text = String(value);
  // A leading =, +, - or @ would run as a formula when the file opens in Excel.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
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
