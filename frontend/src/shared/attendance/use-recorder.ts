'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toProblem } from '@/api/problem';
import { attendanceService } from '@/api/services/teaching';
import type { AttendanceRegister, AttendanceStatus, AttendanceValue } from '@/api/types';
import { contextKey } from '@/platform/access/context';
import { dropDraft, findDraft, keepDraft } from '@/platform/session/drafts';
import { useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useRefreshAdmin } from '@/shared/records/reference';
import { entriesFrom, isMarks, marksOf, sameMarks, withStatus, type Marks } from './marks';

/** Works on plain http as well, where crypto.randomUUID does not exist. */
const newKey = () =>
  [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

/**
 * Everything one teacher does to one register before it is submitted. The marks belong to the
 * version they began with, so the work of somebody else is never written over unseen.
 */
export function useRecorder(register: AttendanceRegister) {
  const client = useQueryClient();
  const keys = useQueryKeys();
  const refresh = useRefreshAdmin();
  const { session } = useWorkspace();
  const context = contextKey(session);
  const record = `attendance/${register.id}`;

  const [base, setBase] = useState(register);
  const [marks, setMarks] = useState<Marks>(() => marksOf(register));
  const [found, setFound] = useState<{ kind: 'restored' | 'outdated'; at: number } | null>(null);
  const [looked, setLooked] = useState(false);
  const [isKept, setIsKept] = useState(false);
  const saved = useMemo(() => marksOf(base), [base]);
  const dirty = !sameMarks(marks, saved);
  // The roster of a day can change too: somebody was enrolled while the page was open.
  const newer =
    register.version !== base.version ||
    register.entries.length !== base.entries.length ||
    register.entries.some(({ student }, index) => base.entries[index]?.student.id !== student.id);
  if (newer && !dirty) {
    setBase(register);
    setMarks(marksOf(register));
  }

  // Read once, after the page has come to life, because the server cannot know it.
  useEffect(() => {
    if (looked) return;
    const draft = findDraft({ context, record }, isMarks);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot know the draft
    setLooked(true);
    if (!draft || dirty || sameMarks(draft.value, saved)) return;
    const fits =
      draft.version === base.version &&
      Object.keys(saved).length === Object.keys(draft.value).length &&
      Object.keys(saved).every((id) => id in draft.value);
    if (fits) setMarks(draft.value);
    setFound({ kind: fits ? 'restored' : 'outdated', at: draft.at });
  }, [looked, context, record, dirty, saved, base.version]);

  useEffect(() => {
    if (!looked) return;
    const place = { context, record };
    if (dirty) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only storage can answer
      setIsKept(keepDraft(place, { version: base.version, at: Date.now(), value: marks }));
    } else {
      dropDraft(place);
      setIsKept(false);
    }
  }, [looked, context, record, dirty, marks, base.version]);

  /** Trying again sends the same key with the same marks, so the work is never done twice. */
  const attempt = useRef({ print: '', key: '' });
  const keyFor = (print: string) => {
    if (attempt.current.print !== print) attempt.current = { print, key: newKey() };
    return attempt.current.key;
  };

  /** `sent` is what the API holds now. What was marked while it was on its way stays unsaved. */
  const taken = (next: AttendanceRegister, sent: Marks) => {
    client.setQueryData(keys.admin.teaching.register(next.id), next);
    dropDraft({ context, record });
    setFound(null);
    setBase(next);
    setMarks((now) => (sameMarks(now, sent) ? marksOf(next) : now));
    void refresh();
  };
  const draft = useMutation({
    mutationFn: (sent: Marks) =>
      attendanceService.saveDraft(base.id, {
        version: base.version,
        entries: entriesFrom(base, sent),
      }),
    onSuccess: taken,
  });
  const submission = useMutation({
    mutationFn: (sent: Marks) => {
      const entries = entriesFrom(base, sent);
      return attendanceService.submit(base.id, {
        version: base.version,
        submissionKey: keyFor(JSON.stringify([base.version, entries])),
        entries,
      });
    },
    onSuccess: taken,
  });

  // Kept the same between presses, so that only the row that changed is drawn again.
  const setStatus = useCallback(
    (studentId: string, status: AttendanceStatus) =>
      setMarks((now) => ({ ...now, [studentId]: withStatus(now[studentId]!, status) })),
    [],
  );
  const setDetail = useCallback(
    (studentId: string, detail: Partial<Omit<AttendanceValue, 'status'>>) =>
      setMarks((now) => ({ ...now, [studentId]: { ...now[studentId]!, ...detail } })),
    [],
  );

  const error = submission.error ?? draft.error;
  const problem = error ? toProblem(error) : null;
  /** What the API found wrong, by student. The request names the students by their place. */
  const refused = new Map<string, Record<string, string>>();
  for (const [field, code] of Object.entries(problem?.fields ?? {})) {
    const [, index, name] = /^entries\.(\d+)\.(\w+)$/.exec(field) ?? [];
    const student = index === undefined ? undefined : base.entries[Number(index)]?.student.id;
    if (student && name) refused.set(student, { ...refused.get(student), [name]: code });
  }

  return {
    base,
    marks,
    dirty,
    isKept,
    found,
    dismissFound: () => setFound(null),
    /** Somebody else saved while these marks were made. */
    newer: (newer && dirty) || problem?.code === 'stale_record',
    setStatus,
    setDetail,
    replace: setMarks,
    /** Goes back to what is saved. */
    discard: () => {
      dropDraft({ context, record });
      setFound(null);
      submission.reset();
      draft.reset();
      setMarks(saved);
    },
    /** Gives up these marks for the version somebody else saved. */
    takeNewer: async () => {
      dropDraft({ context, record });
      submission.reset();
      draft.reset();
      setFound(null);
      const next = await client.fetchQuery({
        queryKey: keys.admin.teaching.register(register.id),
        queryFn: ({ signal }) => attendanceService.register(register.id, signal),
        staleTime: 0,
      });
      setBase(next);
      setMarks(marksOf(next));
    },
    draft,
    submission,
    problem,
    refused,
  } as const;
}

export type Recorder = ReturnType<typeof useRecorder>;
