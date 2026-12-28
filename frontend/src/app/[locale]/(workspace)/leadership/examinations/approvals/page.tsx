import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RegistersPage } from '@/shared/examinations/registers-page';
import { registerKeys, registerQueryOf } from '@/shared/examinations/query';
import { examinationReads } from '@/shared/examinations/reads';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_approvals') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('marks.approve', { anywhere: true });
  const address = await searchParams;
  const reads = examinationReads(session);
  return (
    <Prefetched
      reads={[
        reads.overview,
        reads.registers(registerQueryOf(queryFromPage(address, registerKeys), 'approval')),
      ]}
    >
      <RegistersPage base="/leadership/examinations" view="approval" />
    </Prefetched>
  );
}
