import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { queryFromPage, guardianKeys } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { GuardiansPage } from '@/sections/school-administration/students/guardians-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_guardian_links') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, address] = await Promise.all([
    requireSession('guardians.view', { anywhere: true }),
    searchParams,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.guardianLinks(queryFromPage(address, guardianKeys))]}>
      <GuardiansPage />
    </Prefetched>
  );
}
