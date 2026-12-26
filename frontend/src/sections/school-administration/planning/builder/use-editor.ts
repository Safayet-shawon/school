'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo, useReducer, useRef, useState } from 'react';
import { timetablesService } from '@/api/services/planning';
import type { PeriodTemplate, Timetable, TimetableEntry } from '@/api/types';
import { useQueryKeys } from '@/platform/workspace-context';
import { useOccupancy } from '@/shared/academic-planning/queries';
import { useSettled } from '@/shared/records/use-settled';
import { timesOverlap, type TimeSpan } from '@/shared/school-time';
import {
  boardReducer,
  moveLesson,
  placeLesson,
  removeLesson,
  sameBoard,
  startOf,
  type Board,
  type History,
  type NewLesson,
  type Slot,
} from './board';

/** Work that was not saved yet, so that "back" and "forward" do not lose it. Gone on reload. */
const kept = new Map<string, History>();

const boardOf = (timetable: Pick<Timetable, 'templateId' | 'entries'>): Board => ({
  templateId: timetable.templateId,
  entries: timetable.entries,
});

/** Everything one person does to one draft before it is saved. */
export function useEditor(timetable: Timetable, templates: readonly PeriodTemplate[]) {
  const keys = useQueryKeys();
  const editable = timetable.actions.includes('edit');
  const place = `${keys.admin.all.join(' ')} ${timetable.id} ${timetable.version}`;
  const [history, dispatch] = useReducer(
    (state: History, action: Parameters<typeof boardReducer>[1]) => {
      const next = boardReducer(state, action);
      if (editable) kept.set(place, next);
      return next;
    },
    null,
    () => (editable && kept.get(place)) || startOf(boardOf(timetable)),
  );

  // Someone else's newer version, or the answer to our own save, becomes the new ground.
  const [version, setVersion] = useState(timetable.version);
  if (version !== timetable.version) {
    setVersion(timetable.version);
    dispatch({ type: 'saved', board: boardOf(timetable) });
  }

  const board = history.present;
  const saved = boardOf(timetable);
  const dirty = !sameBoard(board, saved);
  const template = templates.find((item) => item.id === board.templateId) ?? timetable.template;

  const body = { timetableId: timetable.id, templateId: board.templateId, entries: board.entries };
  const print = JSON.stringify(body.entries.map(({ id: _, ...entry }) => entry)) + body.templateId;
  const settled = useSettled(print);
  const check = useQuery({
    queryKey: keys.admin.planning.check(timetable.id, `${timetable.version} ${settled}`),
    queryFn: ({ signal }) =>
      timetablesService.check({ ...body, entries: [...board.entries] }, signal),
    enabled: dirty && settled === print,
    placeholderData: keepPreviousData,
    // The IDs of new lessons exist on this screen only, so another screen cannot use the answer.
    gcTime: 0,
  });
  const conflicts = dirty ? (check.data?.conflicts ?? timetable.conflicts) : timetable.conflicts;

  const occupancy = useOccupancy(timetable.id, editable);
  const change = (entries: readonly TimetableEntry[], templateId = board.templateId) =>
    dispatch({ type: 'change', board: { templateId, entries } });

  return {
    board,
    template,
    dirty,
    editable,
    conflicts,
    checking: dirty && (check.isFetching || settled !== print),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    discard: () => change(saved.entries, saved.templateId),
    place: (slot: Slot, lesson: NewLesson) => change(placeLesson(board.entries, slot, lesson)),
    move: (id: string, slot: Slot) => change(moveLesson(board.entries, id, slot)),
    remove: (id: string) => change(removeLesson(board.entries, id)),
    change,
    /** Whether a teacher or a room is taken at a time, and how strictly. */
    taken: (kind: 'teacher' | 'room', id: string | null, slot: Slot, time: TimeSpan) => {
      const found = (occupancy.data ?? []).filter(
        (item) =>
          item.kind === kind &&
          item.recordId === id &&
          item.weekday === slot.weekday &&
          timesOverlap(item, time),
      );
      if (found.length === 0) return null;
      return found.some((item) => item.strength === 'blocked') ? 'blocked' : 'avoid';
    },
    forget: () => kept.delete(place),
  } as const;
}

export type Editor = ReturnType<typeof useEditor>;

/**
 * Moves the focus to one place of the grid, once it is drawn. A drawer that is still
 * closing holds on to the focus and gives it back at the end, so this waits for it.
 */
export function useFocusCell() {
  const frame = useRef(0);
  return useMemo(
    () => (key: string) => {
      cancelAnimationFrame(frame.current);
      const focus = () => {
        const all = document.querySelectorAll<HTMLElement>(`[data-cell="${key}"]`);
        const cell = [...all].find((item) => item.offsetParent !== null);
        cell?.focus();
        cell?.scrollIntoView({ block: 'center', inline: 'nearest' });
      };
      const wait = (left: number) => {
        const closing = left > 0 && document.querySelector('[role="dialog"]') !== null;
        frame.current = requestAnimationFrame(() => {
          if (closing) wait(left - 1);
          else setTimeout(focus);
        });
      };
      wait(120);
    },
    [],
  );
}
