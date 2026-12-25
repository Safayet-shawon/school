import type { RoleId } from '@/api/types';

export interface WorkspaceDefinition {
  role: RoleId;
  /** First URL segment after the language. */
  slug: string;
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
    role: 'school_admin',
    slug: 'admin',
    phase: '01',
    ready: true,
    areas: ['configuration', 'admissions', 'students', 'academics', 'discipline'],
  },
  {
    role: 'principal',
    slug: 'leadership',
    phase: '13',
    ready: false,
    areas: ['performance', 'attendance', 'results', 'communication'],
  },
  {
    role: 'teacher',
    slug: 'teacher',
    phase: '04',
    ready: false,
    areas: ['timetable', 'attendance', 'lessonPlans', 'homework'],
  },
  {
    role: 'exam_controller',
    slug: 'examinations',
    phase: '06',
    ready: false,
    areas: ['exams', 'results'],
  },
  {
    role: 'student',
    slug: 'student',
    phase: '07',
    ready: false,
    areas: ['timetable', 'homework', 'results'],
  },
  {
    role: 'guardian',
    slug: 'guardian',
    phase: '07',
    ready: false,
    areas: ['attendance', 'results', 'fees', 'communication'],
  },
  { role: 'finance', slug: 'finance', phase: '08', ready: false, areas: ['fees', 'accounts'] },
  {
    role: 'inventory',
    slug: 'inventory',
    phase: '09',
    ready: false,
    areas: ['stock', 'purchasing', 'store'],
  },
  {
    role: 'hr',
    slug: 'hr',
    phase: '10',
    ready: false,
    areas: ['staffRecords', 'attendance', 'payroll'],
  },
  {
    role: 'campus_services',
    slug: 'campus',
    phase: '11',
    ready: false,
    areas: ['assets'],
  },
  {
    role: 'platform_admin',
    slug: 'platform',
    phase: '14',
    ready: false,
    areas: ['institutions', 'billing'],
  },
];

export function workspaceBySlug(slug: string) {
  return workspaces.find((workspace) => workspace.slug === slug);
}

export function workspaceForRole(role: RoleId): WorkspaceDefinition {
  const found = workspaces.find((workspace) => workspace.role === role);
  if (!found) throw new Error(`No workspace is registered for role "${role}"`);
  return found;
}
