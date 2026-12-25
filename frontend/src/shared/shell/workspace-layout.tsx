import { cookies } from 'next/headers';
import { getLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { sidebarCookie } from '@/config/preferences';
import { redirect } from '@/i18n/navigation';
import { workspaceBySlug } from '@/platform/navigation/workspaces';
import { getSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';
import { WorkspaceProvider } from '@/platform/workspace-context';
import { AppShell } from './app-shell';

/**
 * Every workspace route goes through here. It sends people to the right screen;
 * the API still has to refuse requests they are not allowed to make.
 */
export async function WorkspaceLayout({ slug, children }: { slug: string; children: ReactNode }) {
  const workspace = workspaceBySlug(slug);
  if (!workspace) notFound();
  const [institution, session, locale, jar] = await Promise.all([
    getInstitution(),
    getSession(),
    getLocale(),
    cookies(),
  ]);
  if (!session) return redirect({ href: '/login', locale });
  const allowed =
    session.roles.includes(workspace.role) &&
    institution.enabledWorkspaces.includes(workspace.role);
  if (!allowed) return redirect({ href: '/unauthorized', locale });

  return (
    <WorkspaceProvider institution={institution} session={session} slug={slug}>
      <AppShell initiallyCollapsed={jar.get(sidebarCookie)?.value === 'collapsed'}>
        {children}
      </AppShell>
    </WorkspaceProvider>
  );
}
