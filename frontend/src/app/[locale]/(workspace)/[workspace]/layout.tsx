import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/**
 * Serves every workspace that has no folder of its own yet. When a phase builds
 * one, add a sibling folder such as teacher/ and it takes over from this route.
 */
export default async function PlannedWorkspaceLayout({
  children,
  params,
}: LayoutProps<'/[locale]/[workspace]'>) {
  const { workspace } = await params;
  return <WorkspaceLayout slug={workspace}>{children}</WorkspaceLayout>;
}
