import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { workspaceBySlug } from '@/platform/navigation/workspaces';
import { CampusStart } from '@/shared/planned-workspace/campus-start';
import { PlannedStart } from '@/shared/planned-workspace/planned-start';

type Props = PageProps<'/[locale]/[workspace]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const workspace = workspaceBySlug((await params).workspace);
  return workspace ? { title: (await getTranslations('WorkspaceNames'))(workspace.slug) } : {};
}

export default async function PlannedWorkspacePage({ params }: Props) {
  const workspace = workspaceBySlug((await params).workspace);
  if (!workspace) notFound();
  return workspace.ready ? <CampusStart /> : <PlannedStart workspace={workspace} />;
}
