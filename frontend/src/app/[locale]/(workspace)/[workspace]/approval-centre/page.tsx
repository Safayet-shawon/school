import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ApprovalsPage } from '@/sections/leadership/approvals-page';
import { leadershipReads } from '@/sections/leadership/reads';
import { approvalKeys, approvalsFrom } from '@/sections/leadership/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_approval_centre') };
}

export default async function ApprovalCentreRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/approval-centre'>) {
  const reads = leadershipReads(await requireSession('leadership.view', { anywhere: true }));
  const query = approvalsFrom(queryFromPage(await searchParams, approvalKeys));
  return (
    <Prefetched reads={[reads.approvals(query)]}>
      <ApprovalsPage />
    </Prefetched>
  );
}
