'use client';

import type { AiTool } from '@/api/types';
import { workspacesFor, type WorkspaceSlug } from '@/platform/navigation/workspaces';
import { useWorkspace } from '@/platform/workspace-context';

/** The part of the address each tool lives under, and the workspaces that have a page for it. */
export const toolPlaces: Record<AiTool, { path: string; slugs: readonly WorkspaceSlug[] }> = {
  question_paper: { path: 'questions', slugs: ['teacher', 'examinations'] },
  lesson_plan: { path: 'lesson-plans', slugs: ['teacher'] },
  guardian_report: { path: 'reports', slugs: ['teacher', 'leadership'] },
  management_report: { path: 'reports', slugs: ['leadership'] },
  assistant: { path: 'assistant', slugs: ['leadership'] },
};

/**
 * Where a page of a tool is for this person. They stay in the workspace they are in when it has
 * the page. A teacher who also runs the examinations finds the lesson plans in the other one.
 */
export function useAiPaths() {
  const { workspace, session, institution } = useWorkspace();
  const own = workspacesFor(session, institution).map(({ slug }) => slug);
  const base = `/${workspace.slug}/ai`;
  const ofTool = (tool: AiTool, id?: string) => {
    const { path, slugs } = toolPlaces[tool];
    const slug = slugs.includes(workspace.slug)
      ? workspace.slug
      : own.find((item) => slugs.includes(item));
    return slug ? `/${slug}/ai/${path}${id ? `/${id}` : ''}` : null;
  };
  return { base, slug: workspace.slug, ofTool };
}
