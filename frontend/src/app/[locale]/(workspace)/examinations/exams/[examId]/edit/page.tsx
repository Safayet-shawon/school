import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { EditExamPage } from '@/sections/examinations/exam-form';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_list') };
}

export default async function Page({ params }: { params: Promise<{ examId: string }> }) {
  const session = await requireSession('exams.manage');
  const { examId } = await params;
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.exam(examId), reads.options]}>
      <EditExamPage key={examId} examId={examId} />
    </Prefetched>
  );
}
