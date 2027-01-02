import type { Permission, RoleId, Scope } from '@/api/types';

/** What has to be known about a section to decide whether a scope reaches it. */
export interface SectionFacts {
  id: string;
  classId: string;
  shiftId: string;
  yearId: string;
  campusId: string;
}

/** An application has a class, a shift and a campus, but no section yet. */
export type Facts = Omit<SectionFacts, 'id'> & { id?: string };

/** Whether one scope reaches a section. For one subject of it, name the subject as well. */
export function reachesSection(scope: Scope, section: Facts, subjectId?: string): boolean {
  switch (scope.kind) {
    case 'institution':
      return true;
    case 'campus':
      return scope.campusId === section.campusId;
    case 'shift':
      return scope.shift === section.shiftId;
    case 'year':
      return scope.yearId === section.yearId;
    case 'classes':
      return scope.classIds.includes(section.classId);
    case 'sections':
      return section.id !== undefined && scope.sectionIds.includes(section.id);
    case 'subject':
      return (
        section.id !== undefined &&
        subjectId === scope.subjectId &&
        scope.sectionIds.includes(section.id)
      );
  }
}

/**
 * Whether the scopes someone holds include all of a wanted scope. This is the
 * rule behind every delegation: nobody hands on more than they have.
 *
 * It errs on the side of refusing. A shift never includes a whole class, even if
 * all of today's sections are in it, because the class may gain another one.
 */
export function coversScope(
  held: readonly Scope[],
  wanted: Scope,
  sections: readonly SectionFacts[],
): boolean {
  if (held.some((scope) => scope.kind === 'institution')) return true;
  const everySection = (ids: readonly string[], subjectId?: string) =>
    ids.length > 0 &&
    ids.every((id) => {
      const section = sections.find((item) => item.id === id);
      return section && held.some((scope) => reachesSection(scope, section, subjectId));
    });
  switch (wanted.kind) {
    case 'institution':
      return false;
    case 'campus':
      return held.some((scope) => scope.kind === 'campus' && scope.campusId === wanted.campusId);
    case 'shift':
      return held.some((scope) => scope.kind === 'shift' && scope.shift === wanted.shift);
    case 'year':
      return held.some((scope) => scope.kind === 'year' && scope.yearId === wanted.yearId);
    case 'classes':
      return (
        wanted.classIds.length > 0 &&
        wanted.classIds.every((id) =>
          held.some((scope) => scope.kind === 'classes' && scope.classIds.includes(id)),
        )
      );
    case 'sections':
      return everySection(wanted.sectionIds);
    case 'subject':
      return everySection(wanted.sectionIds, wanted.subjectId);
  }
}

/**
 * Permissions whose endpoints answer for one part of the school. Every other
 * permission means the whole school, so delegating it for one shift is refused.
 */
export const narrowPermissions: readonly Permission[] = [
  'attendance.view',
  'academics.view',
  'academics.manage',
  'admissions.view',
  'admissions.review',
  'admissions.decide',
  'enrollments.manage',
  'students.view',
  'students.manage',
  'student_documents.view',
  'guardians.view',
  'guardians.manage',
  'promotions.manage',
  'cover.assign',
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
  'discipline.resolve',
  'discipline.export',
  'discipline.clearance',
  'exams.view',
  'marks.enter',
  'marks.approve',
  'results.view',
  'result_corrections.request',
  'result_corrections.decide',
  'questions.manage',
  'papers.manage',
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
  'leadership.view',
  'notices.draft',
];

/** Handing on the right to delegate would let access spread without anyone noticing. */
export const neverDelegated: readonly Permission[] = ['access.delegate', 'members.manage'];

/** The kinds of scope that make sense for each role, the usual one first. */
export function scopeKindsOf(role: RoleId): readonly Scope['kind'][] {
  switch (role) {
    case 'delegated_admin':
      return ['institution', 'campus', 'shift', 'year', 'classes', 'sections', 'subject'];
    case 'assistant_head':
      return ['shift', 'campus', 'classes', 'institution'];
    case 'class_teacher':
      return ['sections'];
    case 'subject_teacher':
      return ['subject'];
    default:
      return ['institution'];
  }
}
