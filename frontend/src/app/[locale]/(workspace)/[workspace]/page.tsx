import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { PlannedWorkspace } from '@/shared/planned-workspace/planned-workspace';
import { workspaceBySlug } from '@/platform/navigation/workspaces';

type Props = PageProps<'/[locale]/[workspace]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const workspace = workspaceBySlug((await params).workspace);
  return workspace ? { title: (await getTranslations('Roles'))(workspace.role) } : {};
}

export default async function PlannedWorkspacePage({ params }: Props) {
  const workspace = workspaceBySlug((await params).workspace);
  if (!workspace) notFound();
  return <PlannedWorkspace workspace={workspace} />;
}
