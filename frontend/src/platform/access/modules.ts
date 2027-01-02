import type { Institution, Permission, WorkspaceId } from '@/api/types';

/**
 * Which module of the product a right belongs to. A module that an institution does not have, or
 * has switched off, takes its rights with it, for everybody and whatever their role. Rights that
 * are not named here belong to the school itself: they stay as long as one of the roles that give
 * them has an open workspace.
 *
 * Only what somebody asks for is decided here. A change in one module may still be recorded in
 * another, for example a sale of the shop in the accounts of a student.
 */
const byArea: Record<string, WorkspaceId> = {
  exams: 'examinations',
  marks: 'examinations',
  results: 'examinations',
  result_corrections: 'examinations',
  seating: 'examinations',
  invigilation: 'examinations',
  admit_cards: 'examinations',
  questions: 'examinations',
  papers: 'examinations',
  finance: 'finance',
  inventory: 'inventory',
  procurement: 'inventory',
  suppliers: 'inventory',
  store: 'inventory',
  employees: 'hr',
  staff_attendance: 'hr',
  staff_leave: 'hr',
  salaries: 'hr',
  payroll: 'hr',
  assets: 'campus',
  leadership: 'leadership',
};

const byPermission: Partial<Record<Permission, readonly WorkspaceId[]>> = {
  // The questions become question papers.
  'ai.questions': ['examinations'],
  'discipline.acknowledge': ['guardian'],
  // Own duty, leave and payslips belong to one module, the assets somebody holds to another.
  'staff.self': ['hr', 'campus'],
};

/** Any one of these modules is enough. Null means that the right belongs to no module. */
export function modulesOf(permission: Permission): readonly WorkspaceId[] | null {
  const area = byArea[permission.slice(0, permission.indexOf('.'))];
  return byPermission[permission] ?? (area ? [area] : null);
}

export const inModules = (permission: Permission, enabled: readonly WorkspaceId[]) =>
  modulesOf(permission)?.some((id) => enabled.includes(id)) ?? true;

/** Without an institution, as in a list of everything that exists, nothing is switched off. */
export const hasModule = (
  institution: Pick<Institution, 'enabledWorkspaces'> | undefined,
  id: WorkspaceId | undefined,
) => !id || !institution || institution.enabledWorkspaces.includes(id);
