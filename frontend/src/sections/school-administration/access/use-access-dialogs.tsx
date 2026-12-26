'use client';

import { useState } from 'react';
import type { AssignmentRecord } from '@/api/types';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useWorkspace } from '@/platform/workspace-context';

const AccessForm = whenOpened(() => import('./access-form').then((module) => module.AccessForm));
const AssignmentDialog = whenOpened(() =>
  import('./assignment-dialog').then((module) => module.AssignmentDialog),
);

interface Giving {
  delegate: boolean;
  person?: { id: string; name: string };
}

/** Giving access and looking at one grant, from the list and from an account alike. */
export function useAccessDialogs() {
  const ownMember = useWorkspace().session.membership?.id;
  const [form, setForm] = useState<Giving & { open: boolean; key: number }>({
    open: false,
    key: 0,
    delegate: false,
  });
  const [shown, setShown] = useState<{ open: boolean; row: AssignmentRecord | null }>({
    open: false,
    row: null,
  });
  return {
    give: (giving: Giving) => setForm(({ key }) => ({ ...giving, open: true, key: key + 1 })),
    show: (row: AssignmentRecord) => setShown({ open: true, row }),
    element: (
      <>
        <AccessForm
          key={form.key}
          open={form.open}
          onOpenChange={(open: boolean) => setForm((current) => ({ ...current, open }))}
          delegate={form.delegate}
          person={form.person}
        />
        {shown.row ? (
          <AssignmentDialog
            key={shown.row.id}
            open={shown.open}
            onOpenChange={(open: boolean) => setShown((current) => ({ ...current, open }))}
            assignment={shown.row}
            own={shown.row.memberId === ownMember}
          />
        ) : null}
      </>
    ),
  };
}
