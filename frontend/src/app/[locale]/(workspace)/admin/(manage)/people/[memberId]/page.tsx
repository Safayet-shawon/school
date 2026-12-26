import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { MemberPage } from '@/sections/school-administration/people/member-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_people') };
}

export default async function Page({ params }: { params: Promise<{ memberId: string }> }) {
  const [session, { memberId }] = await Promise.all([requireSession('members.view'), params]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.member(memberId), read.reference]}>
      <MemberPage memberId={memberId} />
    </Prefetched>
  );
}
