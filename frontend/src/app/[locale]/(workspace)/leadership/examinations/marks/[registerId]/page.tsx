import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RegisterPage } from '@/shared/examinations/register-page';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_approvals') };
}

export default async function Page({ params }: { params: Promise<{ registerId: string }> }) {
  const session = await requireSession('marks.approve', { anywhere: true });
  const { registerId } = await params;
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.register(registerId)]}>
      <RegisterPage
        key={registerId}
        registerId={registerId}
        back="/leadership/examinations/approvals"
      />
    </Prefetched>
  );
}
