/**
 * Reads CSV text: quoted fields, doubled quotes, line breaks inside quotes, and
 * the marker spreadsheet programs put in front of UTF-8. Empty lines are dropped.
 */
export function parseCsv(source: string): { line: number; cells: string[] }[] {
  const text = source.replace(/^\uFEFF/, '');
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let startedAt = 1;
  const endCell = () => {
    cells.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (cells.some(Boolean)) rows.push({ line: startedAt, cells });
    cells = [];
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (char === '\n') line += 1;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = false;
    } else if (char === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else if (char === ',') endCell();
    else if (char === '\n') {
      endRow();
      startedAt = line;
    } else if (char !== '\r') cell += char;
  }
  endRow();
  return rows;
}

/** A spreadsheet runs a cell that starts like a formula, so such a value is marked as text. */
const safe = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

export const toCsv = (rows: readonly (readonly string[])[]) =>
  `\uFEFF${rows
    .map((row) =>
      row
        .map(safe)
        .map((value) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value))
        .join(','),
    )
    .join('\r\n')}\r\n`;
