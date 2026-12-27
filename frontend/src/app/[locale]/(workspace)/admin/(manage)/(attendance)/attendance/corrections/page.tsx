import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { CorrectionsPage } from '@/shared/attendance/corrections-page';
import { queryFromPage } from '@/shared/records/first-view';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_corrections') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('attendance.report', { anywhere: true });
  const query = queryFromPage(await searchParams, ['status']);
  return (
    <Prefetched reads={[teachingReads(session).corrections(query)]}>
      <CorrectionsPage base="/admin/attendance" />
    </Prefetched>
  );
}
