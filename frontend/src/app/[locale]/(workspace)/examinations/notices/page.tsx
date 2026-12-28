import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { NoticesPage } from '@/shared/notices/notices-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Notices'))('title') };
}

export default async function ExaminationNoticesPage() {
  await requireSession('notices.view');
  return <NoticesPage />;
}
