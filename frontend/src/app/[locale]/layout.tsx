import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { QueryProvider } from '@/api/query-provider';
import { Toaster } from '@/design-system/components/toast';
import { TooltipProvider } from '@/design-system/components/menu';
import { MotionProvider } from '@/design-system/motion/motion-provider';
import { pickText } from '@/i18n/localized';
import { routing } from '@/i18n/routing';
import { getInstitution } from '@/platform/tenancy/server';
import { themeStyle } from '@/platform/tenancy/theme';
import { bengali, latin } from '../fonts';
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
  const [institution, t, messages] = await Promise.all([
    getInstitution(),
    getTranslations('Common'),
    getMessages(),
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
  };

  return (
    <html
      lang={locale}
      className={`${latin.variable} ${bengali.variable}`}
      style={themeStyle(institution.theme)}
    >
      <body>
        <NextIntlClientProvider messages={everyday}>
          <QueryProvider>
            <MotionProvider>
              <TooltipProvider delayDuration={400}>{children}</TooltipProvider>
            </MotionProvider>
          </QueryProvider>
          <Toaster label={t('notificationsRegion')} closeLabel={t('close')} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
