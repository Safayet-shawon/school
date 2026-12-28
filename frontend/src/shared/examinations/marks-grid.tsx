'use client';

import { useTranslations } from 'next-intl';
import { memo, useCallback, useRef, type KeyboardEvent } from 'react';
import type { ExamComponent, MarksRegister } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import {
  absentLetter,
  cellOf,
  exemptLetter,
  problemOf,
  readMark,
  type CellProblem,
} from './marks-text';
import type { MarksEntry } from './use-marks-entry';

type Entry = MarksRegister['entries'][number];
type Rules = MarksRegister['rules'];

interface GridProps {
  entry: MarksEntry;
  /** Points out the empty boxes too, once somebody tried to hand the register in. */
  strict: boolean;
}

/** Where a key leads. Left and right only leave a box from its edge, so that text can be edited. */
function stepOf(event: KeyboardEvent<HTMLInputElement>): readonly [number, number] | null {
  const { key, currentTarget: box } = event;
  if (key === 'Enter') return event.shiftKey ? [-1, 0] : [1, 0];
  if (key === 'ArrowDown') return [1, 0];
  if (key === 'ArrowUp') return [-1, 0];
  const whole = box.selectionStart === 0 && box.selectionEnd === box.value.length;
  if (key === 'ArrowRight' && (whole || box.selectionStart === box.value.length)) return [0, 1];
  if (key === 'ArrowLeft' && (whole || box.selectionEnd === 0)) return [0, -1];
  return null;
}

/**
 * One line per student and one box per part of the paper. On a phone each student becomes a card
 * with the same boxes, so nothing has to be scrolled sideways.
 */
export function MarksGrid({ entry, strict }: GridProps) {
  const t = useTranslations('Examinations.marks');
  const localized = useLocalized();
  const format = useFormat();
  const root = useRef<HTMLDivElement>(null);
  const { base, sheet, setCell, setAll } = entry;
  const { components, rules, entries } = base;

  const move = useCallback(
    (event: KeyboardEvent<HTMLInputElement>, row: number, column: number) => {
      const step = stepOf(event);
      if (!step) return;
      event.preventDefault();
      const next = root.current?.querySelector<HTMLInputElement>(
        `[data-cell="${row + step[0]}-${column + step[1]}"]`,
      );
      next?.focus();
      next?.select();
    },
    [],
  );

  return (
    <div ref={root} role="table" aria-label={t('table')} aria-rowcount={entries.length + 1}>
      <div role="rowgroup" className="max-md:sr-only md:sticky md:top-18 md:z-10 md:bg-surface">
        <div
          role="row"
          className="flex items-end gap-3 border-b border-line px-6 py-2.5 text-caption font-semibold text-ink-secondary"
        >
          <span role="columnheader" className="w-12">
            {t('roll')}
          </span>
          <span role="columnheader" className="min-w-0 flex-1">
            {t('student')}
          </span>
          {components.map((component) => (
            <span role="columnheader" key={component.id} className="w-28">
              <span className="block truncate">{localized(component.name)}</span>
              <span className="font-normal">
                {t('outOf', { marks: format.number(component.maxMarks) })}
              </span>
            </span>
          ))}
          <span role="columnheader" className="w-24">
            {t('wholePaper')}
          </span>
        </div>
      </div>
      <div role="rowgroup">
        {entries.map((row, index) => (
          <Row
            key={row.student.id}
            row={row}
            index={index}
            components={components}
            rules={rules}
            // Only the texts of this student, so that typing redraws one line and not a class.
            texts={components
              .map((component) => sheet[cellOf(row.student.id, component.id)] ?? '')
              .join('\n')}
            strict={strict}
            setCell={setCell}
            setAll={setAll}
            move={move}
          />
        ))}
      </div>
    </div>
  );
}

interface RowProps {
  row: Entry;
  index: number;
  components: readonly ExamComponent[];
  rules: Rules;
  texts: string;
  strict: boolean;
  setCell: MarksEntry['setCell'];
  setAll: MarksEntry['setAll'];
  move: (event: KeyboardEvent<HTMLInputElement>, row: number, column: number) => void;
}

const Row = memo(function Row({
  row,
  index,
  components,
  rules,
  texts,
  strict,
  setCell,
  setAll,
  move,
}: RowProps) {
  const t = useTranslations('Examinations.marks');
  const localized = useLocalized();
  const format = useFormat();
  const { student } = row;
  const name = localized(student.name);
  const values = texts.split('\n');
  const absent = values.every((text) => readMark(text).state === 'absent');
  return (
    <div
      role="row"
      className="border-b border-line px-4 py-3 last:border-b-0 md:flex md:items-start md:gap-3 md:px-6 md:py-2 md:hover:bg-canvas"
    >
      <span role="cell" className="tabular-nums max-md:hidden md:w-12 md:pt-2.5">
        {format.number(student.roll)}
      </span>
      {/* Stays in sight on a phone while the boxes of this student are filled in. */}
      <span
        role="cell"
        className="max-md:sticky max-md:top-16 max-md:z-10 max-md:-mx-4 max-md:block max-md:bg-surface max-md:px-4 max-md:py-1.5 md:min-w-0 md:flex-1 md:pt-1"
      >
        <span className="block font-semibold md:truncate">
          <span className="tabular-nums md:hidden">{format.number(student.roll)}. </span>
          {name}
        </span>
        <span className="block text-caption text-ink-muted">{student.institutionalId}</span>
      </span>
      {components.map((component, column) => (
        <Cell
          key={component.id}
          component={component}
          text={values[column]!}
          rules={rules}
          strict={strict}
          label={`${name}, ${localized(component.name)}`}
          place={`${index}-${column}`}
          onChange={(text) => setCell(student.id, component.id, text)}
          onKeyDown={(event) => move(event, index, column)}
        />
      ))}
      <span role="cell" className="block md:w-24 md:pt-0.5">
        <Button
          type="button"
          variant={absent ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={absent}
          tabIndex={-1}
          className="max-md:mt-2 max-md:w-full"
          onClick={() => setAll(student.id, absent ? '' : absentLetter)}
        >
          {t('absent')}
          <span className="sr-only">: {name}</span>
        </Button>
      </span>
    </div>
  );
});

function Cell({
  component,
  text,
  rules,
  strict,
  label,
  place,
  onChange,
  onKeyDown,
}: {
  component: ExamComponent;
  text: string;
  rules: Rules;
  strict: boolean;
  label: string;
  place: string;
  onChange: (text: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const t = useTranslations('Examinations.marks');
  const localized = useLocalized();
  const format = useFormat();
  const problem = problemOf(component, text, rules);
  const shown = problem === 'missing' && !strict ? null : problem;
  const { state } = readMark(text);
  const id = `mark-${place}`;
  const say = (code: CellProblem) =>
    t(`problem.${code}`, {
      max: format.number(component.maxMarks),
      decimals: rules.decimals,
    });
  return (
    <div role="cell" className="max-md:mt-2 md:w-28">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="min-w-0 flex-1 text-label md:sr-only">
          <span className="md:hidden">
            {localized(component.name)}{' '}
            <span className="text-ink-muted">
              {t('outOf', { marks: format.number(component.maxMarks) })}
            </span>
          </span>
          <span className="sr-only max-md:hidden">{label}</span>
        </label>
        <input
          id={id}
          data-cell={place}
          value={text}
          inputMode="decimal"
          autoComplete="off"
          maxLength={12}
          aria-label={label}
          aria-invalid={shown ? true : undefined}
          aria-describedby={shown ? `${id}-problem` : undefined}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={(event) => event.target.select()}
          className={cn(
            'h-11 w-24 rounded-control border border-line-strong bg-surface px-3 text-right font-semibold tabular-nums md:h-10 md:w-full',
            shown && 'border-danger bg-danger-soft',
            (state === 'absent' || state === 'exempt') && 'bg-warning-soft text-center',
          )}
        />
      </div>
      {/* A keypad for numbers has no letters, so a phone gets these two as buttons. */}
      <div className="mt-1.5 flex justify-end gap-2 md:hidden">
        <Mark
          on={state === 'absent'}
          letter={absentLetter}
          label={t('absentPart')}
          set={onChange}
        />
        {rules.allowExempt ? (
          <Mark
            on={state === 'exempt'}
            letter={exemptLetter}
            label={t('exemptPart')}
            set={onChange}
          />
        ) : null}
      </div>
      {shown ? (
        <p id={`${id}-problem`} className="mt-1 text-caption text-danger max-md:text-right">
          {say(shown)}
        </p>
      ) : state === 'absent' || state === 'exempt' ? (
        <p className="mt-1 text-caption text-ink-secondary max-md:hidden">{t(`state.${state}`)}</p>
      ) : null}
    </div>
  );
}

function Mark({
  on,
  letter,
  label,
  set,
}: {
  on: boolean;
  letter: string;
  label: string;
  set: (text: string) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => set(on ? '' : letter)}
      className="h-11 rounded-control border border-line px-3 text-label font-semibold text-ink-secondary aria-pressed:border-warning aria-pressed:bg-warning-soft aria-pressed:text-ink"
    >
      {label}
    </button>
  );
}
