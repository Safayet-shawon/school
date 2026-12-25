import type { ReactNode } from 'react';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <WorkspaceLayout slug="admin">{children}</WorkspaceLayout>;
}
