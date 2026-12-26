import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { getInstitution } from '@/platform/tenancy/server';
import { PublicFrame } from '@/sections/public-admission/public-frame';

/** For families, without an account. Nothing here asks who is signed in. */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [{ Apply, Records }, institution] = await Promise.all([getMessages(), getInstitution()]);
  return (
    <MoreMessages messages={{ Apply, Records }}>
      <PublicFrame institution={institution}>{children}</PublicFrame>
    </MoreMessages>
  );
}
