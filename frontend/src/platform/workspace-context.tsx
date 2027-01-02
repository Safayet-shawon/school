'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { queryKeys, type QueryKeys } from '@/api/query-keys';
import { expectContext } from '@/api/request-context';
import type { Institution, Permission, Session, WorkspaceId } from '@/api/types';
import { cacheContext, contextKey } from './access/context';
import { hasModule } from './access/modules';
import { can, canEverywhere } from './access/permissions';
import { dropDrafts } from './session/drafts';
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
  const cache = cacheContext(session);
  const keys = useMemo(() => queryKeys(cache), [cache]);

  // A layout effect, so it is in place before any card below sends its first request.
  useLayoutEffect(
    () => expectContext(context, session.accessVersion),
    [context, session.accessVersion],
  );

  // Keys already keep people and rights apart. This also removes the old records from memory.
  useEffect(() => {
    client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== cache });
  }, [client, cache]);
  // Somebody else signed in without the last person signing out.
  useEffect(() => void dropDrafts(session.user.id), [session.user.id]);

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

/** Holds the permission at least somewhere. The answer from the API is limited to that part. */
export function useCanAnywhere() {
  const { session } = useWorkspace();
  return (permission: Permission) => can(session, permission);
}

/** Whether the school has a module open. For parts of a page that no permission stands for. */
export function useHasModule() {
  const { institution } = useWorkspace();
  return (id: WorkspaceId) => hasModule(institution, id);
}
