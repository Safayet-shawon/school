'use client';

import { CircleSlash, DoorOpen, OctagonAlert, Plus, TriangleAlert, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type KeyboardEvent } from 'react';
import type { ScheduleConflict, Timetable, TimetableEntry } from '@/api/types';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { useDates } from '@/shared/forms/use-dates';
import type { Lookup } from '@/shared/records/reference';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { boardDays, boardRows, isAt, slotKey, type Slot } from './board';
import { dragType } from './subject-strip';
import type { Editor } from './use-editor';

export type Severity = 'blocking' | 'warning';

/** The worst thing about each lesson, to mark it in the week. */
export function severities(conflicts: readonly ScheduleConflict[]) {
  const found = new Map<string, Severity>();
  for (const { severity, entryIds } of conflicts) {
    for (const id of entryIds) {
      if (found.get(id) !== 'blocking') found.set(id, severity);
    }
  }
  return found;
}

interface WeekGridProps {
  timetable: Timetable;
  editor: Editor;
  lookup: Lookup;
  /** The teacher of the subject in hand, to show when that teacher is free. */
  held: { subjectId: string; teacherId: string | null } | null;
  onOpen: (slot: Slot, entry?: TimetableEntry) => void;
  onDrop: (slot: Slot, what: { subjectId?: string; entryId?: string }) => void;
  onRemove: (entry: TimetableEntry) => void;
}

/** The whole week. Arrow keys move between places, Enter opens one, Delete empties it. */
export function WeekGrid({
  timetable,
  editor,
  lookup,
  held,
  onOpen,
  onDrop,
  onRemove,
}: WeekGridProps) {
  const t = useTranslations('Planning.builder');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const weekdays = useWeekdays();
  const { weekStartsOn } = useWorkspace().institution;
  const { board, template, editable } = editor;
  const days = boardDays(template, weekStartsOn);
  const rows = boardRows(template.days);
  const lessonRows = rows.filter((row) => row.kind === 'lesson');
  const marks = severities(editor.conflicts);
  const [active, setActive] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [dragged, setDragged] = useState<TimetableEntry | null>(null);

  const slots = lessonRows.map((row) =>
    days.map((weekday): Slot | null => {
      const period = row.periods[weekday];
      return period ? { weekday, periodId: period.id } : null;
    }),
  );
  const firstKey = slots.flat().find((slot) => slot !== null);
  const roving = active ?? (firstKey ? slotKey(firstKey) : null);

  const step = (event: KeyboardEvent<HTMLElement>, row: number, column: number) => {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    let [r, c] = [row + move[0], column + move[1]];
    // A short day leaves gaps, so the step goes on until there is a place to stand.
    while (slots[r] && c >= 0 && c < days.length && !slots[r]![c]) {
      r += move[0];
      c += move[1];
    }
    const next = slots[r]?.[c];
    if (!next) return;
    setActive(slotKey(next));
    event.currentTarget
      .closest('table')
      ?.querySelector<HTMLElement>(`[data-cell="${slotKey(next)}"]`)
      ?.focus();
  };

  // The teacher to look out for: of the subject in hand, or of the lesson on its way.
  const watched = held?.teacherId ?? dragged?.teacherId ?? null;
  const moving = held !== null || dragged !== null;

  return (
    <div
      role="region"
      aria-label={t('gridOf', { name: localized(timetable.section.name) })}
      tabIndex={-1}
      className="overflow-x-auto max-md:hidden print:block print:overflow-visible"
    >
      <table className="w-full min-w-2xl table-fixed border-collapse">
        <caption className="sr-only">
          {t('gridOf', { name: localized(timetable.section.name) })}
          {editable ? ` ${t('gridHelp')}` : ''}
        </caption>
        <thead>
          <tr className="border-b border-line">
            <th
              scope="col"
              className="w-26 px-3 py-3 text-left text-caption font-semibold text-ink-secondary lg:pl-5"
            >
              {words('time')}
            </th>
            {days.map((weekday) => (
              <th key={weekday} scope="col" className="px-2 py-3 text-left font-semibold">
                {weekdays[weekday]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const line = lessonRows.indexOf(row);
            return row.kind === 'pause' ? (
              <tr key={row.key} className="border-b border-line bg-canvas">
                <th
                  scope="row"
                  className="px-3 py-1.5 text-left text-caption font-medium text-ink-muted tabular-nums lg:pl-5"
                >
                  {dates.clock(row.usual.startsAt)}
                </th>
                {days.map((weekday) => {
                  const period = row.periods[weekday];
                  return (
                    <td
                      key={weekday}
                      className="px-2 py-1.5 text-caption font-medium text-ink-secondary"
                    >
                      {period ? localized(period.name) : null}
                      {period && period.startsAt !== row.usual.startsAt
                        ? ` · ${dates.clock(period.startsAt)}`
                        : null}
                    </td>
                  );
                })}
              </tr>
            ) : (
              <tr key={row.key} className="border-b border-line align-top last:border-b-0">
                <th scope="row" className="px-3 py-2 text-left font-normal lg:pl-5">
                  <span className="block text-label font-semibold">
                    {localized(row.usual.name)}
                  </span>
                  <span className="block text-caption text-ink-muted tabular-nums">
                    {dates.clock(row.usual.startsAt)}
                    <br />
                    {dates.clock(row.usual.endsAt)}
                  </span>
                </th>
                {days.map((weekday, column) => {
                  const period = row.periods[weekday];
                  if (!period) {
                    return (
                      <td key={weekday} className="bg-canvas">
                        <span className="sr-only">{t('noPeriod')}</span>
                      </td>
                    );
                  }
                  const slot = { weekday, periodId: period.id };
                  const key = slotKey(slot);
                  const inside = board.entries.filter((entry) => isAt(entry, slot));
                  const taken = moving ? editor.taken('teacher', watched, slot, period) : null;
                  const own = inside[0];
                  const other =
                    period.startsAt !== row.usual.startsAt || period.endsAt !== row.usual.endsAt;
                  return (
                    <td
                      key={weekday}
                      className="h-px p-1"
                      onDragOver={
                        editable
                          ? (event) => {
                              if (!event.dataTransfer.types.includes(dragType)) return;
                              event.preventDefault();
                              setOver(key);
                            }
                          : undefined
                      }
                      onDragLeave={() => setOver((now) => (now === key ? null : now))}
                      onDrop={(event) => {
                        const sent = event.dataTransfer.getData(dragType);
                        setOver(null);
                        setDragged(null);
                        if (!editable || !sent) return;
                        event.preventDefault();
                        onDrop(slot, JSON.parse(sent) as { subjectId?: string; entryId?: string });
                      }}
                    >
                      <Cell
                        cell={key}
                        name={`${weekdays[weekday]}, ${localized(row.usual.name)}`}
                        entry={own}
                        extra={inside.length - 1}
                        lookup={lookup}
                        mark={own ? marks.get(own.id) : undefined}
                        time={other ? dates.hours(period.startsAt, period.endsAt) : undefined}
                        homeRoomId={timetable.homeRoomId}
                        editable={editable}
                        over={over === key}
                        moving={moving}
                        taken={taken}
                        tabIndex={!editable || key === roving ? 0 : -1}
                        onFocus={() => setActive(key)}
                        onKeyDown={(event) => {
                          if (own && (event.key === 'Delete' || event.key === 'Backspace')) {
                            event.preventDefault();
                            onRemove(own);
                          } else step(event, line, column);
                        }}
                        onPress={() => onOpen(slot, own)}
                        onDragStart={setDragged}
                        onDragEnd={() => {
                          setDragged(null);
                          setOver(null);
                        }}
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface CellProps {
  cell: string;
  name: string;
  entry?: TimetableEntry;
  extra: number;
  lookup: Lookup;
  mark?: Severity;
  time?: string;
  homeRoomId: string | null;
  editable: boolean;
  over: boolean;
  moving: boolean;
  taken: 'blocked' | 'avoid' | null;
  tabIndex: number;
  onFocus: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onPress: () => void;
  onDragStart: (entry: TimetableEntry) => void;
  onDragEnd: () => void;
}

function Cell({
  cell,
  name,
  entry,
  extra,
  lookup,
  mark,
  time,
  editable,
  over,
  moving,
  taken,
  onPress,
  onDragStart,
  onDragEnd,
  homeRoomId,
  ...props
}: CellProps) {
  const t = useTranslations('Planning.builder');
  const words = useTranslations('Planning.schedule');
  if (!entry && !editable) {
    return (
      <p className="grid h-full min-h-16 place-items-center rounded-control border border-dashed border-line text-caption text-ink-muted">
        {words('free')}
      </p>
    );
  }
  const Tag = editable ? 'button' : 'div';
  const look = cn(
    'group/cell relative flex size-full min-h-18 flex-col rounded-control text-left text-label transition-[background-color,box-shadow,border-color]',
    editable &&
      'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
    over && 'shadow-[inset_0_0_0_2px_var(--color-primary)]',
  );
  const availability =
    taken && !entry ? (
      <span
        className={cn(
          'flex items-center gap-1 text-caption font-semibold',
          taken === 'blocked' ? 'text-danger' : 'text-warning',
        )}
      >
        {taken === 'blocked' ? (
          <CircleSlash className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
        )}
        {t(taken === 'blocked' ? 'busy' : 'avoids')}
      </span>
    ) : null;

  if (!entry) {
    return (
      <button
        type="button"
        data-cell={cell}
        onClick={onPress}
        {...props}
        className={cn(
          look,
          'items-center justify-center gap-1 border border-dashed border-line text-ink-muted hover:border-primary hover:bg-primary-soft hover:text-primary',
          moving && !taken && 'border-primary-line bg-primary-soft text-primary',
          taken === 'blocked' && 'bg-danger-soft',
        )}
      >
        <span className="sr-only">{t('addAt', { place: name })}</span>
        {time ? <span className="text-caption tabular-nums">{time}</span> : null}
        {availability ?? (
          <Plus
            className={cn(
              'size-5 opacity-0 transition-opacity group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100',
              moving && 'opacity-100',
            )}
            aria-hidden
          />
        )}
      </button>
    );
  }
  const teacher = lookup.name(entry.teacherId);
  const Mark = mark === 'blocking' ? OctagonAlert : TriangleAlert;
  return (
    <Tag
      {...(editable
        ? {
            type: 'button' as const,
            onClick: onPress,
            draggable: true,
            onDragStart: (event: React.DragEvent) => {
              event.dataTransfer.setData(dragType, JSON.stringify({ entryId: entry.id }));
              event.dataTransfer.effectAllowed = 'move';
              onDragStart(entry);
            },
            onDragEnd,
            ...props,
          }
        : {})}
      data-cell={cell}
      className={cn(
        look,
        'gap-0.5 border-l-4 border-primary bg-primary-soft px-2.5 py-2',
        editable && 'cursor-grab hover:shadow-float active:cursor-grabbing',
        mark === 'warning' && 'border-warning',
        mark === 'blocking' && 'border-danger bg-danger-soft',
      )}
    >
      <span className="sr-only">{name}: </span>
      {time ? (
        <span className="text-caption font-medium text-ink-secondary tabular-nums">{time}</span>
      ) : null}
      <span className={cn('font-semibold break-words', mark && 'pr-5')}>
        {lookup.name(entry.subjectId)}
      </span>
      <Detail icon={UserRound}>{teacher || words('noTeacher')}</Detail>
      <Detail icon={DoorOpen} quiet={entry.roomId === homeRoomId}>
        {lookup.name(entry.roomId) || words('noRoom')}
      </Detail>
      {extra > 0 ? (
        <span className="text-caption font-semibold text-danger">
          {t('twice', { count: extra })}
        </span>
      ) : null}
      {mark ? (
        <>
          <Mark
            className={cn(
              'absolute top-2 right-2 size-4 print:hidden',
              mark === 'blocking' ? 'text-danger' : 'text-warning',
            )}
            aria-hidden
          />
          <span className="sr-only">{t(mark === 'blocking' ? 'hasConflict' : 'hasWarning')}</span>
        </>
      ) : null}
    </Tag>
  );
}

function Detail({
  icon: Icon,
  quiet,
  children,
}: {
  icon: typeof UserRound;
  quiet?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'flex items-start gap-1 text-caption',
        quiet ? 'text-ink-muted' : 'text-ink-secondary',
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}
