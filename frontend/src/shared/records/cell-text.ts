/** Blanks and invisible signs a spreadsheet steps over before it looks for a formula. */
const startsFormula = /^'*(?:[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]|[\t\r\n])/u;

/**
 * A spreadsheet runs a cell that starts like a formula. An apostrophe in front marks it as text.
 * A value that has such an apostrophe of its own gets one more, so that reading takes off exactly
 * what writing put on.
 */
export const asCellText = (value: string) => (startsFormula.test(value) ? `'${value}` : value);

/** The value somebody meant, from a file that was written as above. */
export const fromCellText = (cell: string) =>
  cell.startsWith("'") && startsFormula.test(cell) ? cell.slice(1) : cell;
