import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requirePlatform } from '@/platform/session/platform';
import { SubscriptionPage } from '@/sections/platform-administration/subscription-page';
import { platformReads } from '@/sections/platform-administration/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_subscriptions') };
}

export default async function SubscriptionRoute({
  params,
}: {
  params: Promise<{ subscriptionId: string }>;
}) {
  const { subscriptionId } = await params;
  const reads = platformReads(await requirePlatform('platform.billing.view'));
  return (
    <Prefetched reads={[reads.subscription(subscriptionId), reads.options]}>
      <SubscriptionPage subscriptionId={subscriptionId} />
    </Prefetched>
  );
}
