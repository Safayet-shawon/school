import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { workspaceBySlug } from '@/platform/navigation/workspaces';
import { PlannedStart } from '@/shared/planned-workspace/planned-start';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WorkspaceNames'))('guardian') };
}

export default function GuardianStartPage() {
  return <PlannedStart workspace={workspaceBySlug('guardian')!} />;
}
