import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RegisterPage } from '@/shared/attendance/register-page';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_registers') };
}

export default async function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  const [session, { sessionId: raw }] = await Promise.all([
    requireSession('attendance.view', { anywhere: true }),
    params,
  ]);
  // The name of a register holds a sign that some browsers write as a code in the address.
  const sessionId = decodeURIComponent(raw);
  return (
    <Prefetched reads={[teachingReads(session).register(sessionId)]}>
      <RegisterPage key={sessionId} sessionId={sessionId} base="/teacher/attendance" />
    </Prefetched>
  );
}
