import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NoticesPage } from '@/shared/notices/notices-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Notices'))('title') };
}

export default function WorkspaceNoticesPage() {
  return <NoticesPage />;
}
