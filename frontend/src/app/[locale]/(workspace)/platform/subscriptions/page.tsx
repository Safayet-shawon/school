import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import type { SubscriptionQuery } from '@/api/services/platform';
import { requirePlatform } from '@/platform/session/platform';
import { SubscriptionsPage } from '@/sections/platform-administration/subscriptions-page';
import { platformReads } from '@/sections/platform-administration/reads';
import { subscriptionKeys } from '@/sections/platform-administration/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_subscriptions') };
}

export default async function SubscriptionsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = platformReads(await requirePlatform('platform.billing.view'));
  return (
    <Prefetched
      reads={[
        reads.subscriptions(queryFromPage(asked, subscriptionKeys) as SubscriptionQuery),
        reads.options,
      ]}
    >
      <SubscriptionsPage />
    </Prefetched>
  );
}
