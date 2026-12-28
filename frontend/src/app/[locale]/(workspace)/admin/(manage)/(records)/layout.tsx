import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** Admission and student records. Their words travel only with these pages. */
export default async function RecordsLayout({ children }: { children: ReactNode }) {
  const { Records, Admission, Students, Discipline, Portal } = await getMessages();
  return (
    <MoreMessages
      messages={{
        Records,
        Admission,
        Students,
        Discipline,
        Portal: { requests: Portal.requests, errors: Portal.errors },
      }}
    >
      {children}
    </MoreMessages>
  );
}
