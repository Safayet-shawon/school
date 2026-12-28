'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState, type KeyboardEvent } from 'react';
import type { Seat, SeatingRoom } from '@/api/types';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';

export interface SeatPerson {
  id: string;
  name: string;
  /** Section and roll, short enough for one place. */
  short: string;
}

/**
 * The places of one room as they stand in it. One place is in the tab order, the arrow keys go
 * to the others, and Enter or a tap picks somebody up or sets them down.
 */
export function SeatGrid({
  room,
  name,
  seats,
  people,
  picked,
  onPress,
  disabled,
}: {
  room: SeatingRoom;
  name: string;
  seats: readonly Seat[];
  people: ReadonlyMap<string, SeatPerson>;
  picked: string | null;
  onPress: (row: number, column: number, studentId: string | null) => void;
  disabled: boolean;
}) {
  const t = useTranslations('Examinations.seating');
  const format = useFormat();
  const grid = useRef<HTMLTableElement>(null);
  const [active, setActive] = useState({ row: 1, column: 1 });
  const at = new Map(seats.map((seat) => [`${seat.row}-${seat.column}`, seat.studentId]));
  const count = (length: number) => Array.from({ length }, (_, index) => index + 1);
  // A smaller room may have lost the place that was active.
  const row = Math.min(active.row, room.rows);
  const column = Math.min(active.column, room.columns);

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, readonly [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      Home: [0, 1 - column],
      End: [0, room.columns - column],
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const next = {
      row: Math.min(Math.max(row + step[0], 1), room.rows),
      column: Math.min(Math.max(column + step[1], 1), room.columns),
    };
    setActive(next);
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-place="${next.row}-${next.column}"]`)
      ?.focus();
  };

  return (
    <div data-scrolls-sideways className="overflow-x-auto pb-1">
      <table
        ref={grid}
        role="grid"
        aria-label={t('gridOf', { room: name })}
        onKeyDown={onKeyDown}
        className="border-separate border-spacing-1.5"
      >
        <tbody>
          {count(room.rows).map((line) => (
            <tr key={line}>
              <th scope="row" className="pr-1 text-caption font-medium text-ink-muted tabular-nums">
                <span className="sr-only">{t('row')} </span>
                {format.number(line)}
              </th>
              {count(room.columns).map((place) => {
                const studentId = at.get(`${line}-${place}`) ?? null;
                const person = studentId ? people.get(studentId) : undefined;
                const where = t('place', {
                  row: format.number(line),
                  column: format.number(place),
                });
                return (
                  <td key={place} className="p-0">
                    <button
                      type="button"
                      data-place={`${line}-${place}`}
                      tabIndex={line === row && place === column ? 0 : -1}
                      disabled={disabled}
                      aria-pressed={studentId !== null && studentId === picked}
                      title={person?.name}
                      onFocus={() => setActive({ row: line, column: place })}
                      onClick={() => onPress(line, place, studentId)}
                      className={cn(
                        'relative grid h-14 w-32 content-center rounded-control border px-1.5 text-center text-caption transition-colors enabled:hover:border-primary',
                        studentId
                          ? 'border-line-strong bg-surface aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white'
                          : 'border-dashed border-line-strong bg-canvas text-ink-muted',
                      )}
                    >
                      {/* Said, not shown: where in the room this place is. */}
                      <span className="sr-only">{where}: </span>
                      {person ? (
                        <>
                          <span className="truncate font-semibold">{person.name}</span>{' '}
                          <span className="truncate">{person.short}</span>
                        </>
                      ) : (
                        <span>{studentId ? '?' : t('free')}</span>
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
