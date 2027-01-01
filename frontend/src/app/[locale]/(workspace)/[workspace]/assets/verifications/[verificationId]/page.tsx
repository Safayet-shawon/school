import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { VerificationPage } from '@/sections/assets/verification-page';
import { assetReads } from '@/sections/assets/reads';
import { lineKeys } from '@/sections/assets/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_verifications') };
}

export default async function VerificationRoute({
  params,
  searchParams,
}: PageProps<'/[locale]/[workspace]/assets/verifications/[verificationId]'>) {
  const { verificationId } = await params;
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  const query = queryFromPage(await searchParams, lineKeys);
  return (
    <Prefetched reads={[reads.verification(verificationId), reads.lines(verificationId, query)]}>
      <VerificationPage verificationId={verificationId} />
    </Prefetched>
  );
}
