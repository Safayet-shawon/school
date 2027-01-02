import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { requireModule } from '@/platform/session/server';

/** Only the words for somebody's own assets, next to the ones every page here has. */
export default async function MyAssetsLayout({ children }: { children: ReactNode }) {
  await requireModule('campus');
  const { my, condition, errors } = (await getMessages()).Assets;
  return <MoreMessages messages={{ Assets: { my, condition, errors } }}>{children}</MoreMessages>;
}
