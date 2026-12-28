'use client';

import { createContext, use, useMemo, type ReactNode } from 'react';

interface Who {
  /** "self" for a student. For a guardian the child, whose link the API checks each time. */
  studentId: string;
  /** Where the pages about this student begin. */
  base: string;
  /** Speaks to the student, or about the child. */
  own: boolean;
}

const WhoContext = createContext<Who>({ studentId: 'self', base: '/student', own: true });

/** Marks everything below as being about one linked child, with that child's own cache keys. */
export function AboutChild({ studentId, children }: { studentId: string; children: ReactNode }) {
  const who = useMemo(
    () => ({ studentId, base: `/guardian/children/${studentId}`, own: false }),
    [studentId],
  );
  return (
    // The key drops every filter and open day of the child shown before.
    <WhoContext key={studentId} value={who}>
      {children}
    </WhoContext>
  );
}

/** Whose pages these are. Without a child around it, the signed-in student. */
export const useWho = () => use(WhoContext);
