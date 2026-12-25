'use client';

import { createContext, use, type ReactNode } from 'react';
import type { Institution, Session } from '@/api/types';
import { can, type Permission } from './access/permissions';
import { workspaceBySlug, type WorkspaceDefinition } from './navigation/workspaces';

interface WorkspaceValue {
  institution: Institution;
  session: Session;
  workspace: WorkspaceDefinition;
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

interface WorkspaceProviderProps {
  institution: Institution;
  session: Session;
  slug: string;
  children: ReactNode;
}

export function WorkspaceProvider({
  institution,
  session,
  slug,
  children,
}: WorkspaceProviderProps) {
  const workspace = workspaceBySlug(slug);
  if (!workspace) throw new Error(`Unknown workspace "${slug}"`);
  return (
    <WorkspaceContext value={{ institution, session, workspace }}>{children}</WorkspaceContext>
  );
}

export function useWorkspace() {
  const value = use(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return value;
}

/** Decides what to show. The backend decides what is allowed. */
export function useCan() {
  const { workspace } = useWorkspace();
  return (permission: Permission) => can(workspace.role, permission);
}
