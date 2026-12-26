import type { AcademicReference, SubjectCategory, SubjectMappingInput } from '@/api/types';

export const subjectCategories = [
  'language',
  'mathematics',
  'science',
  'business',
  'humanities',
  'religion',
  'technology',
  'arts',
  'physical',
  'other',
] as const satisfies readonly SubjectCategory[];

/** The sections a subject is taught in: those chosen, or every one the groups allow. */
export const sectionsFor = (
  reference: AcademicReference,
  plan: Pick<SubjectMappingInput, 'yearId' | 'classId' | 'groupIds' | 'sectionIds'>,
) =>
  reference.sections.filter(
    (section) =>
      section.yearId === plan.yearId &&
      section.classId === plan.classId &&
      section.status === 'active' &&
      (plan.groupIds.length === 0 || plan.groupIds.includes(section.groupId ?? '')) &&
      (plan.sectionIds.length === 0 || plan.sectionIds.includes(section.id)),
  );
