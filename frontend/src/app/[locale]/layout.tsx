import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { QueryProvider } from '@/api/query-provider';
import { Toaster } from '@/design-system/components/toast';
import { TooltipProvider } from '@/design-system/components/menu';
import { pickText } from '@/i18n/localized';
import { routing } from '@/i18n/routing';
import { WarmUp } from '@/i18n/warm-up';
import { getInstitution } from '@/platform/tenancy/server';
import { themeStyle } from '@/platform/tenancy/theme';
import { Connection } from '@/shared/pwa/connection';
import { banglaWord, bengali, latin } from '../fonts';
import '../globals.css';

interface LayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Pick<LayoutProps, 'params'>): Promise<Metadata> {
  const { locale } = await params;
  const [institution, t] = await Promise.all([getInstitution(), getTranslations('Meta')]);
  const school = pickText(institution.name, locale);
  return {
    title: { default: school, template: `%s · ${pickText(institution.shortName, locale)}` },
    description: t('description', { school }),
    icons: { icon: institution.emblem.icon, apple: institution.emblem.icon },
    robots: { index: false, follow: false },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const institution = await getInstitution();
  return {
    themeColor: institution.theme.signature,
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
  };
}

export default async function RootLayout({ children, params }: LayoutProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [institution, t, messages, sent] = await Promise.all([
    getInstitution(),
    getTranslations('Common'),
    getMessages(),
    headers(),
  ]);
  // Larger areas bring their own words. See MoreMessages in their layouts.
  const everyday = {
    ...messages,
    Admin: undefined,
    Records: undefined,
    Apply: undefined,
    Admission: undefined,
    Students: undefined,
    Own: undefined,
    Planning: undefined,
    Teaching: undefined,
    Examinations: undefined,
    Finance: undefined,
    Hr: undefined,
    Inventory: undefined,
    Assets: undefined,
    Ai: undefined,
    Leadership: undefined,
    Platform: undefined,
    // The reasons for a refusal stay. Other areas name theirs with the same codes, such as "decided".
    Portal: { errors: messages.Portal.errors },
    Discipline: { errors: messages.Discipline.errors },
  };

  return (
    <html
      lang={locale}
      className={`${latin.variable} ${bengali.variable} ${banglaWord.variable}`}
      style={themeStyle(institution.theme)}
    >
      <head>
        {/* With cookies, because in the demo they say which school it is. */}
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
      </head>
      <body>
        <WarmUp locale={locale} nonce={sent.get('x-nonce') ?? undefined} />
        <NextIntlClientProvider messages={everyday}>
          <QueryProvider>
            <TooltipProvider delayDuration={400}>{children}</TooltipProvider>
          </QueryProvider>
          <Connection />
          <Toaster label={t('notificationsRegion')} closeLabel={t('close')} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
