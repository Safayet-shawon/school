import type { Institution, RoleId, Session, WorkspaceId } from '@/api/types';

/** The platform workspace belongs to Zerosoft26, not to any institution. */
export type WorkspaceSlug = WorkspaceId | 'platform';

export interface WorkspaceDefinition {
  /** First URL segment after the language. */
  slug: WorkspaceSlug;
  /** Delivery phase. A workspace is open once `ready` is true. */
  phase: string;
  ready: boolean;
  /** Keys under Workspaces.areas that describe what will live here. */
  areas: readonly AreaKey[];
}

export type AreaKey =
  | 'configuration'
  | 'admissions'
  | 'students'
  | 'academics'
  | 'timetable'
  | 'attendance'
  | 'discipline'
  | 'exams'
  | 'results'
  | 'lessonPlans'
  | 'homework'
  | 'fees'
  | 'accounts'
  | 'stock'
  | 'purchasing'
  | 'store'
  | 'staffRecords'
  | 'payroll'
  | 'assets'
  | 'performance'
  | 'communication'
  | 'institutions'
  | 'billing';

export const workspaces: readonly WorkspaceDefinition[] = [
  {
    slug: 'admin',
    phase: '01',
    ready: true,
    areas: ['configuration', 'admissions', 'students', 'academics', 'discipline'],
  },
  {
    slug: 'leadership',
    phase: '13',
    ready: false,
    areas: ['performance', 'attendance', 'results', 'communication'],
  },
  {
    slug: 'teacher',
    phase: '04',
    ready: false,
    areas: ['timetable', 'attendance', 'lessonPlans', 'homework'],
  },
  {
    slug: 'examinations',
    phase: '06',
    ready: false,
    areas: ['exams', 'results'],
  },
  {
    slug: 'student',
    phase: '07',
    ready: false,
    areas: ['timetable', 'homework', 'results'],
  },
  {
    slug: 'guardian',
    phase: '07',
    ready: false,
    areas: ['attendance', 'results', 'fees', 'communication'],
  },
  { slug: 'finance', phase: '08', ready: false, areas: ['fees', 'accounts'] },
  {
    slug: 'inventory',
    phase: '09',
    ready: false,
    areas: ['stock', 'purchasing', 'store'],
  },
  {
    slug: 'hr',
    phase: '10',
    ready: false,
    areas: ['staffRecords', 'attendance', 'payroll'],
  },
  {
    slug: 'campus',
    phase: '11',
    ready: false,
    areas: ['assets'],
  },
  {
    slug: 'platform',
    phase: '14',
    ready: false,
    areas: ['institutions', 'billing'],
  },
];

export function workspaceBySlug(slug: string) {
  return workspaces.find((workspace) => workspace.slug === slug);
}

/** Where each role works. Several roles can share a workspace. */
export const workspaceOfRole: Record<RoleId, WorkspaceId> = {
  school_admin: 'admin',
  delegated_admin: 'admin',
  principal: 'leadership',
  assistant_head: 'leadership',
  class_teacher: 'teacher',
  subject_teacher: 'teacher',
  exam_controller: 'examinations',
  student: 'student',
  guardian: 'guardian',
  finance: 'finance',
  inventory: 'inventory',
  hr: 'hr',
  campus_services: 'campus',
  general_staff: 'campus',
};

/** The workspaces this person can open, their main one first. */
export function workspacesFor(
  session: Session,
  institution?: Pick<Institution, 'enabledWorkspaces'>,
): WorkspaceDefinition[] {
  const own = (session.membership?.assignments ?? [])
    .map(({ role }) => workspaceOfRole[role])
    .filter((id) => !institution || institution.enabledWorkspaces.includes(id));
  const slugs = new Set<WorkspaceSlug>(own);
  if (session.platform) slugs.add('platform');
  return [...slugs].map((slug) => workspaceBySlug(slug)!);
}
