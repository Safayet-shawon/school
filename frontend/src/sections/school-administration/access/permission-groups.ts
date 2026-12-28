import type { Permission, RoleId } from '@/api/types';

/** Permissions in the order and groups people think in. */
export const permissionGroups = {
  overview: ['dashboard.view'],
  attendance: [
    'attendance.view',
    'attendance.record',
    'attendance.submit',
    'attendance_corrections.request',
    'attendance_corrections.decide',
    'attendance.report',
    'attendance.export',
    'classroom.record',
  ],
  requests: ['approvals.view', 'approvals.decide', 'cover.assign'],
  notices: ['notices.view', 'notices.publish'],
  school: [
    'settings.view',
    'settings.manage',
    'academics.view',
    'academics.manage',
    'calendar.view',
    'calendar.manage',
    'policies.view',
    'policies.manage',
  ],
  admission: [
    'admissions.view',
    'admissions.review',
    'admissions.decide',
    'admissions.configure',
    'enrollments.manage',
  ],
  teaching: [
    'timetables.view',
    'timetables.manage',
    'timetables.publish',
    'curriculum.view',
    'curriculum.manage',
    'curriculum.approve',
    'curriculum.progress',
    'planning.view',
    'planning.manage',
  ],
  students: [
    'students.view',
    'students.manage',
    'student_documents.view',
    'guardians.view',
    'guardians.manage',
    'promotions.manage',
    'students.import',
  ],
  discipline: [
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
  ],
  examinations: [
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
  ],
  people: ['members.view', 'members.manage', 'access.delegate'],
  records: ['imports.manage', 'audit.view'],
} as const satisfies Record<string, readonly Permission[]>;

export type PermissionGroup = keyof typeof permissionGroups;
export const permissionGroupNames = Object.keys(permissionGroups) as PermissionGroup[];
export const allPermissions: readonly Permission[] = Object.values(permissionGroups).flat();

/** Follow from an enrollment or a verified guardian link. Nobody gives them by hand. */
const byAdmission: readonly RoleId[] = ['student', 'guardian'];
export const staffRoles = [
  'school_admin',
  'principal',
  'delegated_admin',
  'assistant_head',
  'class_teacher',
  'subject_teacher',
  'exam_controller',
  'finance',
  'inventory',
  'hr',
  'campus_services',
  'general_staff',
] as const satisfies readonly RoleId[];
export const allRoles: readonly RoleId[] = [...staffRoles, ...byAdmission];
