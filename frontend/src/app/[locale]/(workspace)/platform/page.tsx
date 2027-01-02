import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import type { PlatformOverviewQuery } from '@/api/services/platform';
import { zerosoftBrand } from '@/config/zerosoft';
import { pickText } from '@/i18n/localized';
import { requirePlatform } from '@/platform/session/platform';
import { PlatformDashboard } from '@/sections/platform-administration/dashboard-page';
import { platformReads } from '@/sections/platform-administration/reads';
import { overviewQuery } from '@/sections/platform-administration/views';

export async function generateMetadata(): Promise<Metadata> {
  // The pattern of a layout counts only for the pages below it, and this one stands beside it.
  const [t, locale] = await Promise.all([getTranslations('Shell'), getLocale()]);
  return { title: { absolute: `${t('nav_overview')} · ${pickText(zerosoftBrand.name, locale)}` } };
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function PlatformDashboardRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = platformReads(await requirePlatform());
  return (
    <Prefetched
      reads={[
        reads.overview(overviewQuery((key) => one(asked[key])) as PlatformOverviewQuery),
        reads.options,
      ]}
    >
      <PlatformDashboard />
    </Prefetched>
  );
}
