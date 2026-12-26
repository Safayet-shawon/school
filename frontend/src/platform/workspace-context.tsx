'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { queryKeys, type QueryKeys } from '@/api/query-keys';
import { expectContext } from '@/api/request-context';
import type { Institution, Permission, Session } from '@/api/types';
import { contextKey } from './access/context';
import { canEverywhere } from './access/permissions';
import { workspaceBySlug, type WorkspaceDefinition } from './navigation/workspaces';

interface WorkspaceValue {
  institution: Institution;
  session: Session;
  workspace: WorkspaceDefinition;
  keys: QueryKeys;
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
  const client = useQueryClient();
  const context = contextKey(session);
  const keys = useMemo(() => queryKeys(context), [context]);

  // A layout effect, so it is in place before any card below sends its first request.
  useLayoutEffect(() => expectContext(context), [context]);

  // Keys already keep people apart. This also removes the last person's records from memory.
  useEffect(() => {
    client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== context });
  }, [client, context]);

  return (
    <WorkspaceContext value={{ institution, session, workspace, keys }}>
      {children}
    </WorkspaceContext>
  );
}

export function useWorkspace() {
  const value = use(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return value;
}

/** Cache keys for the signed-in person at this institution. */
export const useQueryKeys = () => useWorkspace().keys;

/** Decides what to show. The backend decides what is allowed. */
export function useCan() {
  const { session } = useWorkspace();
  return (permission: Permission) => canEverywhere(session, permission);
}
