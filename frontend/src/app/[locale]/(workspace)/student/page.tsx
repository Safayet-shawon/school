import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { workspaceBySlug } from '@/platform/navigation/workspaces';
import { PlannedStart } from '@/shared/planned-workspace/planned-start';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WorkspaceNames'))('student') };
}

export default function StudentStartPage() {
  return <PlannedStart workspace={workspaceBySlug('student')!} />;
}
