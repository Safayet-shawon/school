import type { Metadata } from 'next';
import { getLocale, getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { zerosoftBrand } from '@/config/zerosoft';
import { pickText } from '@/i18n/localized';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';
import './platform.css';

export async function generateMetadata(): Promise<Metadata> {
  const name = pickText(zerosoftBrand.name, await getLocale());
  return {
    title: { default: name, template: `%s · ${name}` },
    icons: { icon: zerosoftBrand.emblem.icon },
  };
}

/** The control plane of Zerosoft26. It belongs to no school and loads no words about one. */
export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const { Admin, Platform } = await getMessages();
  const { common, errors } = Admin;
  return (
    <WorkspaceLayout slug="platform" brand={zerosoftBrand}>
      {/* Tells platform.css that this is the control plane. */}
      <span hidden data-control-plane />
      <MoreMessages messages={{ Admin: { common, errors }, Platform }}>{children}</MoreMessages>
    </WorkspaceLayout>
  );
}
