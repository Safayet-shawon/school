import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { workspaceBySlug } from '@/platform/navigation/workspaces';
import { PlannedStart } from '@/shared/planned-workspace/planned-start';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WorkspaceNames'))('teacher') };
}

export default function TeacherStartPage() {
  return <PlannedStart workspace={workspaceBySlug('teacher')!} />;
}
