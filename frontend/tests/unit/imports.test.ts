import { describe, expect, it } from 'vitest';
import { importColumns, importExamples, importKinds } from '@/platform/imports/columns';
import { parseCsv, toCsv } from '@/platform/imports/csv';
import {
  guessMapping,
  missingColumns,
  readImportFile,
  rowsFor,
  type ImportFile,
} from '@/sections/school-administration/imports/import-file';
import { send, setUpMockApi } from './mock-api';
import { answerOf, data, refused } from './phase-02';

const cells = (text: string) => parseCsv(text).map((row) => row.cells);
const file = (text: string, name = 'rooms.csv') => new File([text], name, { type: 'text/csv' });

describe('CSV', () => {
  it('reads quotes, commas and line breaks inside a cell', () => {
    expect(cells('\uFEFFa,"b, ""c""",d\r\n"x\ny",,z\r\n')).toEqual([
      ['a', 'b, "c"', 'd'],
      ['x\ny', '', 'z'],
    ]);
  });

  it('keeps the line numbers a spreadsheet shows', () => {
    expect(parseCsv('a\n\n"b\nc"\nd').map((row) => row.line)).toEqual([1, 3, 5]);
  });

  it('writes what it can read back, and never a formula', () => {
    expect(cells(toCsv([['a,b', 'c"d', 'ক']]))).toEqual([['a,b', 'c"d', 'ক']]);
    expect(toCsv([['=SUM(A1)', '-1']])).toContain("'=SUM(A1),'-1");
  });
});

describe('an import file', () => {
  it('is refused when it is not a small CSV with rows', async () => {
    expect(await readImportFile(file('a,b\n1,2', 'rooms.xlsx'))).toBe('file_type');
    expect(await readImportFile(file('a,b'))).toBe('file_empty');
    expect(await readImportFile(file(`a\n${'x\n'.repeat(501)}`))).toBe('too_many');
    expect(await readImportFile(file(`a\n${'x'.repeat(1024 * 1024)}`))).toBe('file_size');
  });

  it('is refused with a name longer than the history keeps', async () => {
    const named = (length: number) => file('a,b\n1,2', `${'n'.repeat(length - 4)}.csv`);
    expect(await readImportFile(named(121))).toBe('file_name');
    expect(await readImportFile(named(120))).toMatchObject({ name: named(120).name });
  });

  it('loses a password column before anything else can see it', async () => {
    const read = (await readImportFile(
      file('code,Password,PIN,name_en\nR1,hunter2,1234,Room'),
    )) as ImportFile;
    expect(read.hadSecrets).toBe(true);
    expect(read.headings).toEqual(['code', 'name_en']);
    expect(JSON.stringify(read)).not.toMatch(/hunter2|1234/);
  });

  it('matches columns by the template name or the name on the screen', () => {
    const mapping = guessMapping('rooms', ['Room code', 'name_en', 'Other'], (column) =>
      column === 'code' ? 'Room code' : `Label ${column}`,
    );
    expect(mapping).toEqual({ code: 0, name_en: 1 });
    expect(missingColumns('rooms', mapping)).toContain('campus');
    expect(missingColumns('rooms', mapping)).not.toContain('floor');
  });
});

describe('templates', () => {
  setUpMockApi();

  it.each(importKinds)('the %s example is a row the school accepts', async (kind) => {
    const text = toCsv([importColumns[kind], importExamples[kind]]);
    const read = (await readImportFile(file(text, `${kind}.csv`))) as ImportFile;
    const mapping = guessMapping(kind, read.headings, (column) => column);
    const response = await send(
      '/imports/preview',
      { kind, fileName: read.name, rows: rowsFor(kind, read, mapping) },
      { account: 'usr_farhana' },
    );
    expect((await response.json()).rows).toEqual([{ line: 2, result: 'valid', problems: [] }]);
  });
});

describe('the name of an imported file', () => {
  setUpMockApi();

  const row = Object.fromEntries(
    importColumns.rooms.map((column, index) => [column, importExamples.rooms[index]!]),
  );
  const sent = (path: string, length: number) =>
    send(
      path,
      { kind: 'rooms', fileName: 'n'.repeat(length), rows: [{ line: 2, values: row }] },
      { account: 'usr_farhana' },
    );

  it.each(['/imports/preview', '/imports'])(
    'refuses 121 letters at %s and saves nothing',
    async (path) => {
      const { body } = await refused(() => sent(path, 121), 422);
      expect(body.fields).toEqual({ fileName: 'too_long' });
    },
  );

  it('is kept whole at 120 letters, in the history and the record of changes', async () => {
    const { status, body } = await answerOf(await sent('/imports', 120));
    expect(status).toBe(201);
    expect(body).toMatchObject({ fileName: 'n'.repeat(120), added: 1 });
    expect(data().imports[0]!.fileName).toBe('n'.repeat(120));
    expect(data().audit[0]!.resourceName.en).toBe('n'.repeat(120));
  });
});
