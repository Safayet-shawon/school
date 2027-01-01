'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { timetablesService } from '@/api/services/planning';
import type { PeriodTemplate, Timetable, TimetableEntry } from '@/api/types';
import { contextKey } from '@/platform/access/context';
import { dropDraft, findDraft, keepDraft, whenForgotten } from '@/platform/session/drafts';
import { useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useOccupancy } from '@/shared/academic-planning/queries';
import { useSettled } from '@/shared/records/use-settled';
import { timesOverlap, type TimeSpan } from '@/shared/school-time';
import {
  boardReducer,
  isBoard,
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

/** Every step of work that was not saved yet, so that "back" and "forward" do not lose it. */
const kept = new Map<string, { version: number; history: History }>();
whenForgotten(() => kept.clear());

const boardOf = (timetable: Pick<Timetable, 'templateId' | 'entries'>): Board => ({
  templateId: timetable.templateId,
  entries: timetable.entries,
});

/** What happened to work that an earlier visit left unsaved. */
export type Found = { kind: 'restored' | 'outdated'; at: number };

/** Everything one person does to one draft before it is saved. */
export function useEditor(timetable: Timetable, templates: readonly PeriodTemplate[]) {
  const keys = useQueryKeys();
  const editable = timetable.actions.includes('edit');
  const place = `${keys.admin.all.join(' ')} ${timetable.id}`;
  // The version the work began with. A newer one never slips under unsaved changes.
  const [base, setBase] = useState(timetable);
  const [history, dispatch] = useReducer(
    (state: History, action: Parameters<typeof boardReducer>[1]) => {
      const next = boardReducer(state, action);
      if (editable) kept.set(place, { version: base.version, history: next });
      return next;
    },
    null,
    () => {
      const steps = kept.get(place);
      return editable && steps?.version === timetable.version
        ? steps.history
        : startOf(boardOf(timetable));
    },
  );

  const [letGo, setLetGo] = useState(false);
  const board = history.present;
  const saved = useMemo(() => boardOf(base), [base]);
  const dirty = !sameBoard(board, saved);
  const newer = timetable.version > base.version;
  if (newer && (!dirty || letGo)) {
    setBase(timetable);
    setLetGo(false);
    dispatch({ type: letGo ? 'reset' : 'saved', board: boardOf(timetable) });
  }

  // The same in the browser tab, for a reload. It is read once, after the page has come to life.
  const { session } = useWorkspace();
  const context = contextKey(session);
  const record = `timetable/${timetable.id}`;
  const [found, setFound] = useState<Found | null>(null);
  const [looked, setLooked] = useState(false);
  const [isKept, setIsKept] = useState(false);
  useEffect(() => {
    if (looked) return;
    const draft = findDraft({ context, record }, isBoard);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot know the draft
    setLooked(true);
    if (!draft || dirty || sameBoard(draft.value, saved)) return;
    if (editable && draft.version === base.version) {
      dispatch({ type: 'change', board: draft.value });
      setFound({ kind: 'restored', at: draft.at });
    } else {
      setFound({ kind: 'outdated', at: draft.at });
    }
  }, [looked, context, record, dirty, saved, editable, base.version]);
  useEffect(() => {
    if (!looked) return;
    const place = { context, record };
    if (dirty) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only storage can answer
      setIsKept(keepDraft(place, { version: base.version, at: Date.now(), value: board }));
    } else {
      dropDraft(place);
      setIsKept(false);
    }
  }, [looked, context, record, dirty, board, base.version]);

  const forget = useCallback(() => {
    kept.delete(place);
    dropDraft({ context, record });
    setFound(null);
  }, [place, context, record]);
  const template = templates.find((item) => item.id === board.templateId) ?? base.template;

  const body = { timetableId: timetable.id, templateId: board.templateId, entries: board.entries };
  const print = JSON.stringify(body.entries.map(({ id: _, ...entry }) => entry)) + body.templateId;
  const settled = useSettled(print);
  const check = useQuery({
    queryKey: keys.admin.planning.check(timetable.id, `${base.version} ${settled}`),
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
    /** Whether a reload would bring the unsaved changes back. */
    isKept,
    found,
    dismissFound: () => setFound(null),
    /** Someone else saved while these changes were made. They cannot be saved on top of that. */
    newer: newer && dirty,
    version: base.version,
    /** Goes back to the lessons as they are saved. */
    discard: () => {
      forget();
      dispatch({ type: 'reset', board: saved });
    },
    /** Gives up the changes for the version someone else saved. */
    takeNewer: () => {
      setFound(null);
      setLetGo(true);
    },
    /** The API holds `sent` now. What was changed while it was on its way stays unsaved. */
    saved: (next: Timetable, sent: Board) => {
      forget();
      setBase(next);
      if (sameBoard(board, sent)) dispatch({ type: 'saved', board: boardOf(next) });
    },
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
    forget,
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
