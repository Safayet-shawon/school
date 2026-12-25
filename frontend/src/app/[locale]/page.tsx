import { redirect } from '@/i18n/navigation';
import { homePath } from '@/platform/session/client';
import { getSession } from '@/platform/session/server';

export default async function StartPage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  const session = await getSession();
  redirect({ href: session ? homePath(session) : '/login', locale: locale as 'en' | 'bn' });
}
