import type { Metadata } from 'next';
import { getLocale, getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { zerosoftBrand } from '@/config/zerosoft';
import { pickText } from '@/i18n/localized';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

export async function generateMetadata(): Promise<Metadata> {
  const name = pickText(zerosoftBrand.name, await getLocale());
  return {
    title: { default: name, template: `%s · ${name}` },
    icons: { icon: zerosoftBrand.emblem.icon },
  };
}

const { primary, signature, secondary, sun } = zerosoftBrand.theme;
/** The page is inside the frame of a school, whose colours must not reach the control plane. */
const colours = `:root{--brand-primary:${primary}!important;--brand-signature:${signature}!important;--brand-secondary:${secondary}!important;--brand-sun:${sun}!important}`;

/** The control plane of Zerosoft26. It belongs to no school and loads no words about one. */
export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const { Admin, Platform } = await getMessages();
  const { common, errors } = Admin;
  return (
    <WorkspaceLayout slug="platform" brand={zerosoftBrand}>
      <style>{colours}</style>
      <MoreMessages messages={{ Admin: { common, errors }, Platform }}>{children}</MoreMessages>
    </WorkspaceLayout>
  );
}
