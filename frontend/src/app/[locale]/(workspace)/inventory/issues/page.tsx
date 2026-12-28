import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { IssuesPage } from '@/sections/inventory/issues-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { issueKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_stock_issues') };
}

export default async function IssuesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('inventory.view'));
  return (
    <Prefetched reads={[reads.issues(queryFromPage(asked, issueKeys)), reads.setup]}>
      <IssuesPage />
    </Prefetched>
  );
}
