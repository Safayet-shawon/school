'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { examinationService } from '@/api/services/examinations';
import type { MarksRegister } from '@/api/types';
import { contextKey } from '@/platform/access/context';
import { dropDraft, findDraft, keepDraft } from '@/platform/session/drafts';
import { useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useRefreshAdmin } from '@/shared/records/reference';
import {
  cellOf,
  countSheet,
  entriesOf,
  isSheet,
  sameSheet,
  sheetOf,
  type Sheet,
} from './marks-text';

/**
 * Everything a teacher does to one register before it is handed in. The marks belong to the
 * version they began with, so the work of somebody else is never written over unseen.
 */
export function useMarksEntry(register: MarksRegister) {
  const client = useQueryClient();
  const keys = useQueryKeys();
  const refresh = useRefreshAdmin();
  const keyFor = useSubmissionKey();
  const { session } = useWorkspace();
  const context = contextKey(session);
  const { id } = register.summary;
  const record = `exam-marks/${id}`;

  const [base, setBase] = useState(register);
  const [sheet, setSheet] = useState<Sheet>(() => sheetOf(register));
  const [found, setFound] = useState<{ kind: 'restored' | 'outdated'; at: number } | null>(null);
  const [looked, setLooked] = useState(false);
  const [isKept, setIsKept] = useState(false);
  const saved = useMemo(() => sheetOf(base), [base]);
  const dirty = !sameSheet(sheet, saved);
  // The class list can change too: somebody was enrolled while the page was open.
  const newer =
    register.summary.version !== base.summary.version ||
    register.entries.length !== base.entries.length ||
    register.entries.some(({ student }, index) => base.entries[index]?.student.id !== student.id);
  if (newer && !dirty) {
    setBase(register);
    setSheet(sheetOf(register));
  }
  const { version } = base.summary;

  // Read once, after the page has come to life, because the server cannot know it.
  useEffect(() => {
    if (looked) return;
    const draft = findDraft({ context, record }, isSheet);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot know the draft
    setLooked(true);
    if (!draft || dirty || sameSheet(draft.value, saved)) return;
    const fits =
      draft.version === version &&
      Object.keys(saved).length === Object.keys(draft.value).length &&
      Object.keys(saved).every((cell) => cell in draft.value);
    if (fits) setSheet(draft.value);
    setFound({ kind: fits ? 'restored' : 'outdated', at: draft.at });
  }, [looked, context, record, dirty, saved, version]);

  useEffect(() => {
    if (!looked) return;
    const place = { context, record };
    if (dirty) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only storage can answer
      setIsKept(keepDraft(place, { version, at: Date.now(), value: sheet }));
    } else {
      dropDraft(place);
      setIsKept(false);
    }
  }, [looked, context, record, dirty, sheet, version]);

  /** `sent` is what the API holds now. What was typed while it was on its way stays unsaved. */
  const taken = (next: MarksRegister, sent: Sheet) => {
    client.setQueryData(keys.admin.examinations.register(id), next);
    setFound(null);
    setBase(next);
    setSheet((now) => (sameSheet(now, sent) ? sheetOf(next) : now));
    void refresh();
  };
  const save = useMutation({
    mutationFn: (sent: Sheet) =>
      examinationService.saveMarks(id, { version, entries: entriesOf(base, sent) }),
    onSuccess: taken,
  });
  // What is on the screen is saved first, so that exactly this is handed in.
  const submission = useMutation({
    mutationFn: async (sent: Sheet) => {
      let now = version;
      if (!sameSheet(sent, saved)) {
        const stored = await examinationService.saveMarks(id, {
          version,
          entries: entriesOf(base, sent),
        });
        taken(stored, sent);
        now = stored.summary.version;
      }
      return examinationService.submitMarks(id, {
        version: now,
        submissionKey: keyFor(['submit', id, now]),
      });
    },
    onSuccess: taken,
  });

  // Kept the same between presses, so that only the row that changed is drawn again.
  const setCell = useCallback(
    (studentId: string, componentId: string, text: string) =>
      setSheet((now) => ({ ...now, [cellOf(studentId, componentId)]: text })),
    [],
  );
  const { components } = base;
  const setAll = useCallback(
    (studentId: string, text: string) =>
      setSheet((now) => ({
        ...now,
        ...Object.fromEntries(components.map((item) => [cellOf(studentId, item.id), text])),
      })),
    [components],
  );

  return {
    base,
    sheet,
    dirty,
    newer: newer && dirty,
    found,
    isKept,
    counts: useMemo(() => countSheet(base, sheet), [base, sheet]),
    save,
    submission,
    error: submission.error ?? save.error,
    setCell,
    setAll,
    /** Throws the unsaved marks away and shows what the school's records hold. */
    startOver: () => {
      dropDraft({ context, record });
      setFound(null);
      save.reset();
      submission.reset();
      setBase(register);
      setSheet(sheetOf(register));
    },
    leave: () => dropDraft({ context, record }),
  };
}

export type MarksEntry = ReturnType<typeof useMarksEntry>;
