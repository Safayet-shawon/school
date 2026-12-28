import type {
  ComponentMark,
  ExamComponent,
  MarksRegister,
  MarkState,
  StudentMarksInput,
} from '@/api/types';
import { markProblem, type MarkProblem } from '@/platform/examinations/calculate';
import { latinDigits } from '@/shared/digits';

/** What stands in each box, by student and part. One text per box keeps typing fast. */
export type Sheet = Readonly<Record<string, string>>;

export const cellOf = (studentId: string, componentId: string) => `${studentId}/${componentId}`;

/** The letters a teacher types for a student who has no marks. */
export const absentLetter = 'A';
export const exemptLetter = 'E';

const letterOf: Partial<Record<MarkState, string>> = {
  absent: absentLetter,
  exempt: exemptLetter,
};

export const textOf = ({ state, marks }: Pick<ComponentMark, 'state' | 'marks'>) =>
  letterOf[state] ?? (state === 'present' && marks !== null ? String(marks) : '');

/** Reads a box. A text that is no number stays one, so that it can be pointed out. */
export function readMark(text: string): Pick<ComponentMark, 'state' | 'marks'> {
  const plain = latinDigits(text.trim()).replace('٫', '.');
  if (plain === '') return { state: 'not_entered', marks: null };
  if (/^(a|ab|অ)$/i.test(plain)) return { state: 'absent', marks: null };
  if (/^(e|ex|ছ)$/i.test(plain)) return { state: 'exempt', marks: null };
  return {
    state: 'present',
    marks: /^-?\d{1,6}(\.\d{1,6})?$/.test(plain) ? Number(plain) : Number.NaN,
  };
}

export type CellProblem = MarkProblem | 'malformed';

export function problemOf(
  component: Pick<ExamComponent, 'maxMarks'>,
  text: string,
  rules: MarksRegister['rules'],
): CellProblem | null {
  const mark = readMark(text);
  if (Number.isNaN(mark.marks)) return 'malformed';
  return markProblem(component, mark, {
    marksDecimals: rules.decimals,
    allowExempt: rules.allowExempt,
  });
}

export const sheetOf = ({ entries, components }: MarksRegister): Sheet =>
  Object.fromEntries(
    entries.flatMap((entry) =>
      components.map((component) => {
        const mark = entry.components.find((item) => item.componentId === component.id);
        return [cellOf(entry.student.id, component.id), mark ? textOf(mark) : ''];
      }),
    ),
  );

export const sameSheet = (a: Sheet, b: Sheet) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.keys(a).every((cell) => a[cell] === b[cell]);

export const isSheet = (value: unknown): value is Sheet =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((text) => typeof text === 'string');

export const entriesOf = (register: MarksRegister, sheet: Sheet): StudentMarksInput[] =>
  register.entries.map(({ student }) => ({
    studentId: student.id,
    components: register.components.map((component) => ({
      componentId: component.id,
      ...readMark(sheet[cellOf(student.id, component.id)] ?? ''),
    })),
  }));

/** What a register holds so far. A student is complete once every part has an answer. */
export function countSheet(register: MarksRegister, sheet: Sheet) {
  const counts = { complete: 0, missing: 0, absent: 0, invalid: 0, boxesMissing: 0 };
  for (const { student } of register.entries) {
    let missing = 0;
    let invalid = 0;
    let absent = 0;
    for (const component of register.components) {
      const text = sheet[cellOf(student.id, component.id)] ?? '';
      const problem = problemOf(component, text, register.rules);
      if (problem === 'missing') missing += 1;
      else if (problem) invalid += 1;
      else if (readMark(text).state === 'absent') absent += 1;
    }
    counts.boxesMissing += missing;
    counts.invalid += invalid;
    if (missing > 0) counts.missing += 1;
    else if (invalid === 0) counts.complete += 1;
    if (absent > 0) counts.absent += 1;
  }
  return counts;
}
