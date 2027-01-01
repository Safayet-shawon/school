import type {
  Grant,
  Membership,
  Permission,
  RoleAssignment,
  RoleId,
  Scope,
  UserCategory,
} from '@/api/types';
import { neverDelegated } from '@/platform/access/scopes';

/**
 * Stands in for the backend's access rules, which own these decisions. Screens
 * never read this file: they only see the grants that arrive with the session.
 */
export const everything: readonly Permission[] = [
  'dashboard.view',
  'attendance.view',
  'attendance.export',
  'approvals.view',
  'approvals.decide',
  'cover.assign',
  'notices.view',
  'notices.publish',
  'notices.draft',
  'leadership.view',
  'settings.view',
  'settings.manage',
  'academics.view',
  'academics.manage',
  'members.view',
  'members.manage',
  'access.delegate',
  'calendar.view',
  'calendar.manage',
  'policies.view',
  'policies.manage',
  'imports.manage',
  'audit.view',
  'admissions.view',
  'admissions.configure',
  'admissions.review',
  'admissions.decide',
  'enrollments.manage',
  'students.view',
  'students.manage',
  'students.import',
  'student_documents.view',
  'guardians.view',
  'guardians.manage',
  'promotions.manage',
  'timetables.view',
  'timetables.manage',
  'timetables.publish',
  'curriculum.view',
  'curriculum.manage',
  'curriculum.approve',
  'curriculum.progress',
  'planning.view',
  'planning.manage',
  'attendance.record',
  'attendance.submit',
  'attendance.report',
  'attendance_corrections.request',
  'attendance_corrections.decide',
  'classroom.record',
  'discipline.view',
  'discipline.report',
  'discipline.assign_tasks',
  'discipline.verify',
  'discipline.manage',
  'discipline.escalate',
  'discipline.meetings',
  'discipline.acknowledge',
  'discipline.resolve',
  'discipline.export',
  'discipline.clearance',
  'discipline.override',
  'exams.view',
  'exams.manage',
  'exams.publish',
  'marks.enter',
  'marks.verify',
  'marks.approve',
  'results.view',
  'results.publish',
  'results.export',
  'result_corrections.request',
  'result_corrections.decide',
  'seating.manage',
  'invigilation.manage',
  'invigilation.own',
  'admit_cards.manage',
  'questions.manage',
  'papers.manage',
  'papers.review',
  'finance.view',
  'finance.configure',
  'finance.bill',
  'finance.collect',
  'finance.adjust',
  'finance.approve',
  'finance.account',
  'finance.reconcile',
  'finance.export',
  'inventory.view',
  'inventory.manage',
  'inventory.approve',
  'procurement.view',
  'procurement.request',
  'procurement.manage',
  'procurement.receive',
  'procurement.approve',
  'suppliers.payment',
  'store.sell',
  'store.authorize',
  'store.report',
  'staff.self',
  'employees.view',
  'employees.manage',
  'staff_attendance.view',
  'staff_attendance.manage',
  'staff_attendance.decide',
  'staff_leave.manage',
  'staff_leave.decide',
  'salaries.view',
  'salaries.manage',
  'payroll.prepare',
  'payroll.approve',
  'payroll.disburse',
  'assets.view',
  'assets.manage',
  'assets.assign',
  'assets.maintain',
  'assets.verify',
  'assets.request_disposal',
  'assets.approve_disposal',
  'assets.costs',
  'assets.export',
  'ai.questions',
  'ai.lessons',
  'ai.insights',
  'ai.support',
  'ai.reports',
  'ai.assistant',
  'ai.configure',
];

export const roleTemplates: Record<RoleId, readonly Permission[]> = {
  school_admin: everything,
  delegated_admin: ['notices.view', 'staff.self'],
  principal: everything,
  assistant_head: [
    'staff.self',
    'leadership.view',
    'notices.draft',
    'attendance.view',
    'attendance.export',
    'attendance.report',
    'attendance_corrections.decide',
    'academics.view',
    'members.view',
    'notices.view',
    'admissions.view',
    'admissions.review',
    'students.view',
    'student_documents.view',
    'guardians.view',
    'cover.assign',
    'timetables.view',
    'timetables.manage',
    'curriculum.view',
    'planning.view',
    'discipline.view',
    'discipline.assign_tasks',
    'discipline.verify',
    'discipline.manage',
    'discipline.escalate',
    'discipline.meetings',
    'discipline.resolve',
    'discipline.export',
    'discipline.clearance',
    'exams.view',
    'marks.approve',
    'results.view',
    'ai.insights',
    'ai.support',
    'ai.assistant',
  ],
  // A class teacher follows the whole section. Changing plans and progress comes with a subject.
  class_teacher: [
    'staff.self',
    'attendance.view',
    'attendance.record',
    'attendance.submit',
    'attendance_corrections.request',
    'classroom.record',
    'academics.view',
    'members.view',
    'notices.view',
    'timetables.view',
    'curriculum.view',
    'planning.view',
    'discipline.view',
    'discipline.report',
    'discipline.assign_tasks',
    'discipline.verify',
    'discipline.manage',
    'discipline.escalate',
    'discipline.meetings',
    'discipline.resolve',
    'exams.view',
    'marks.enter',
    'results.view',
    'result_corrections.request',
    'invigilation.own',
    'ai.insights',
    'ai.support',
    'ai.reports',
  ],
  // Only the lessons of the subject. The register of another subject stays out of sight.
  subject_teacher: [
    'staff.self',
    'attendance.view',
    'attendance.record',
    'attendance.submit',
    'attendance_corrections.request',
    'classroom.record',
    'academics.view',
    'notices.view',
    'timetables.view',
    'curriculum.view',
    'curriculum.progress',
    'planning.view',
    'planning.manage',
    'discipline.view',
    'discipline.report',
    'discipline.assign_tasks',
    'discipline.verify',
    'discipline.escalate',
    'discipline.resolve',
    'exams.view',
    'marks.enter',
    'result_corrections.request',
    'invigilation.own',
    'questions.manage',
    'papers.manage',
    'ai.questions',
    'ai.lessons',
    'ai.insights',
  ],
  // Runs examinations and checks marks. Entering, approving and correcting them belongs to others.
  exam_controller: [
    'staff.self',
    'notices.view',
    'exams.view',
    'exams.manage',
    'exams.publish',
    'marks.verify',
    'results.view',
    'results.publish',
    'results.export',
    'seating.manage',
    'invigilation.manage',
    'admit_cards.manage',
    'questions.manage',
    'papers.manage',
    'papers.review',
    'ai.questions',
  ],
  student: ['notices.view'],
  guardian: ['notices.view', 'discipline.acknowledge'],
  // Does the daily work. Approving a discount or a refund belongs to somebody else.
  finance: [
    'notices.view',
    'finance.view',
    'finance.configure',
    'finance.bill',
    'finance.collect',
    'finance.adjust',
    'finance.account',
    'finance.reconcile',
    'finance.export',
    'staff.self',
    // Pays what somebody else approved, and keeps the books that hold it.
    'payroll.disburse',
  ],
  // Keeps the stock, buys and runs the shop counter. Approving any of it belongs to somebody else.
  inventory: [
    'notices.view',
    'staff.self',
    'inventory.view',
    'inventory.manage',
    'procurement.view',
    'procurement.request',
    'procurement.manage',
    'procurement.receive',
    'store.sell',
    'store.report',
  ],
  // Asks for goods and buys them. Taking them in is left to whoever keeps the stock.
  procurement: [
    'notices.view',
    'staff.self',
    'inventory.view',
    'procurement.view',
    'procurement.request',
    'procurement.manage',
  ],
  // Sells at the counter and sees only the own sales.
  cashier: ['notices.view', 'staff.self', 'store.sell'],
  // Prepares the payroll. Approving it and paying it out belong to two other people.
  hr: [
    'notices.view',
    'staff.self',
    'employees.view',
    'employees.manage',
    'staff_attendance.view',
    'staff_attendance.manage',
    'staff_attendance.decide',
    'staff_leave.manage',
    'staff_leave.decide',
    'salaries.view',
    'salaries.manage',
    'payroll.prepare',
  ],
  // Keeps the register of assets. Agreeing to a disposal belongs to somebody else.
  campus_services: [
    'notices.view',
    'staff.self',
    'assets.view',
    'assets.manage',
    'assets.assign',
    'assets.maintain',
    'assets.verify',
    'assets.request_disposal',
    'assets.costs',
    'assets.export',
  ],
  general_staff: ['notices.view', 'staff.self'],
};

export type RoleOverrides = Partial<Record<RoleId, Permission[]>>;

/**
 * An institution can change what a role means without touching any other
 * institution. These are the starting changes; later ones are saved with its records.
 */
export const institutionPolicies: Record<string, RoleOverrides> = {
  meghna: { exam_controller: [...roleTemplates.exam_controller, 'attendance.view'] },
};

/** Who may read a notice depends on its audience, not on a shift or a section. */
export const alwaysInstitutionWide: readonly Permission[] = ['notices.view'];

/** These follow from an enrollment or a verified link. Nobody gives them by hand. */
export const familyRoles = ['student', 'guardian'] as const satisfies readonly RoleId[] &
  readonly UserCategory[];

export const isFamily = (category: UserCategory | undefined) =>
  familyRoles.some((item) => item === category);

/**
 * Whether a role belongs on this kind of account. A teacher may also be a parent, so
 * staff can hold the guardian role. The account of a student or a guardian holds
 * nothing but its own role, whoever asks and whatever they hold themselves.
 */
export const roleFits = (category: UserCategory, role: RoleId) =>
  !isFamily(category) || role === category;

export function activeAssignments(assignments: readonly RoleAssignment[], today: string) {
  return assignments.filter(({ delegation }) => !delegation || delegation.endsOn >= today);
}

/** Whether the person who delegated may still do this, over all of this scope, today. */
export type Holds = (userId: string, permission: Permission, scope: Scope) => boolean;

/** Adds up a person's roles into what they may do. */
export function resolveGrants(
  slug: string,
  assignments: readonly RoleAssignment[],
  holds: Holds,
  overrides: RoleOverrides = institutionPolicies[slug] ?? {},
): Grant[] {
  const grants = new Map<string, Grant>();
  for (const { role, scope, delegation } of assignments) {
    const base = overrides[role] ?? roleTemplates[role];
    const extra = (role === 'delegated_admin' && delegation ? delegation.permissions : []).filter(
      (permission) =>
        !neverDelegated.includes(permission) && holds(delegation!.grantedBy, permission, scope),
    );
    for (const permission of [...base, ...extra]) {
      const reach = alwaysInstitutionWide.includes(permission)
        ? ({ kind: 'institution' } as const)
        : scope;
      grants.set(`${permission} ${JSON.stringify(reach)}`, { permission, scope: reach });
    }
  }
  return [...grants.values()];
}

const audienceOf = (role: RoleId): Membership['audiences'][number] =>
  role === 'student' ? 'students' : role === 'guardian' ? 'guardians' : 'staff';

export const audiencesOf = (assignments: readonly RoleAssignment[]): Membership['audiences'] => [
  ...new Set(assignments.map(({ role }) => audienceOf(role))),
];
