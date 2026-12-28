import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { NotificationsPage } from '@/shared/portal/notifications-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_notifications') };
}

export default async function Page() {
  await requireSession();
  return <NotificationsPage />;
}
