import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { CyclePage } from '@/sections/school-administration/admission/cycle-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_admission_settings') };
}

export default async function Page({ params }: { params: Promise<{ cycleId: string }> }) {
  const [session, { cycleId }] = await Promise.all([
    requireSession('admissions.configure'),
    params,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.cycles, read.reference]}>
      <CyclePage cycleId={cycleId} />
    </Prefetched>
  );
}
