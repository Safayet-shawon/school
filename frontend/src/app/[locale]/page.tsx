import { cookies } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { homePath } from '@/platform/session/client';
import { getSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';

export default async function StartPage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  const [session, institution, jar] = await Promise.all([
    getSession(),
    getInstitution(),
    cookies(),
  ]);
  // Until someone chooses a language, the school's own first language is used.
  const language = jar.has('NEXT_LOCALE') ? (locale as 'en' | 'bn') : institution.defaultLanguage;
  redirect({ href: session ? homePath(session, institution) : '/login', locale: language });
}
