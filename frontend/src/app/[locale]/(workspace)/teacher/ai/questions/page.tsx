import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PaperWizardPage } from '@/shared/ai/paper/wizard';
import { aiReads } from '@/shared/ai/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_ai_questions') };
}

export default async function Page() {
  const session = await requireSession('ai.questions', { anywhere: true });
  const reads = aiReads(session);
  return (
    <Prefetched reads={[reads.options, reads.usage]}>
      <PaperWizardPage />
    </Prefetched>
  );
}
