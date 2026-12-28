import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { workspaceBySlug } from '@/platform/navigation/workspaces';
import { PlannedStart } from '@/shared/planned-workspace/planned-start';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WorkspaceNames'))('leadership') };
}

export default function LeadershipStartPage() {
  return <PlannedStart workspace={workspaceBySlug('leadership')!} />;
}
