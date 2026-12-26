import 'server-only';
import { Prefetched } from '@/api/prefetched';
import { canEverywhere } from '@/platform/access/permissions';
import type { WorkspaceDefinition } from '@/platform/navigation/workspaces';
import { requireSession } from '@/platform/session/server';
import { NoticesCard } from '@/shared/notices/notices-card';
import { noticesRead } from '@/shared/notices/reads';
import { PlannedWorkspace } from './planned-workspace';

/** What is coming, next to the notices that are already there. */
export async function PlannedStart({ workspace }: { workspace: WorkspaceDefinition }) {
  const session = await requireSession();
  if (!canEverywhere(session, 'notices.view')) return <PlannedWorkspace workspace={workspace} />;
  return (
    <PlannedWorkspace workspace={workspace}>
      <Prefetched reads={[noticesRead(session)]}>
        <NoticesCard />
      </Prefetched>
    </PlannedWorkspace>
  );
}
