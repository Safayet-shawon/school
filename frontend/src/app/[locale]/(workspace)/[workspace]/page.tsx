import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Prefetched } from '@/api/prefetched';
import { canEverywhere } from '@/platform/access/permissions';
import { requireSession } from '@/platform/session/server';
import { NoticesCard } from '@/shared/notices/notices-card';
import { noticesRead } from '@/shared/notices/reads';
import { PlannedWorkspace } from '@/shared/planned-workspace/planned-workspace';
import { workspaceBySlug } from '@/platform/navigation/workspaces';

type Props = PageProps<'/[locale]/[workspace]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const workspace = workspaceBySlug((await params).workspace);
  return workspace ? { title: (await getTranslations('WorkspaceNames'))(workspace.slug) } : {};
}

export default async function PlannedWorkspacePage({ params }: Props) {
  const workspace = workspaceBySlug((await params).workspace);
  if (!workspace) notFound();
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
