import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/** Phase 07 builds this workspace. Until then it holds the record and the notices. */
export default async function GuardianLayout({ children }: { children: ReactNode }) {
  const { Records, Own, Discipline, Admin } = await getMessages();
  return (
    <WorkspaceLayout slug="guardian">
      <MoreMessages messages={{ Records, Own, Discipline, Admin: { errors: Admin.errors } }}>
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
