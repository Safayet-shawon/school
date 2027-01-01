import type { AiTool, Permission, Session } from '@/api/types';
import { can, canEverywhere, scopesOf } from '@/platform/access/permissions';
import { reachesSection, type Facts } from '@/platform/access/scopes';
import type { Dataset } from '../types';

/**
 * Who may use which tool, and for which part of the school. Every tool needs its own permission
 * and, for the same place, the permission of the module its facts come from. So a tool never
 * opens a record that its own page would not show. It is asked again on every request.
 */
export const reaches = (
  session: Session,
  permission: Permission,
  section: Facts | undefined,
  subjectId?: string,
) =>
  section !== undefined &&
  scopesOf(session, permission).some((scope) => reachesSection(scope, section, subjectId));

const both = (
  session: Session,
  permissions: readonly Permission[],
  section: Facts | undefined,
  subjectId?: string,
) => permissions.every((permission) => reaches(session, permission, section, subjectId));

export const writesQuestions = (session: Session, section: Facts, subjectId: string) =>
  both(session, ['ai.questions', 'questions.manage'], section, subjectId);
export const writesLessons = (session: Session, section: Facts, subjectId: string) =>
  both(session, ['ai.lessons', 'planning.manage'], section, subjectId);

/** A paper is for a class, so one section of it that somebody teaches is enough. */
export const reachesPaper = (
  data: Dataset,
  session: Session,
  { classId, subjectId }: { classId: string; subjectId: string },
) =>
  (canEverywhere(session, 'ai.questions') && canEverywhere(session, 'questions.manage')) ||
  data.sections.some(
    (section) => section.classId === classId && writesQuestions(session, section, subjectId),
  );

const sectionOf = (data: Dataset, id: string | null) => data.sections.find((row) => row.id === id);

/** The whole section, or only one subject of it. */
export const seesInsights = (
  data: Dataset,
  session: Session,
  sectionId: string,
  subjectId?: string,
) => both(session, ['ai.insights', 'attendance.view'], sectionOf(data, sectionId), subjectId);

export const seesSupport = (data: Dataset, session: Session, sectionId: string) =>
  both(session, ['ai.support', 'attendance.view'], sectionOf(data, sectionId));

export const writesReports = (data: Dataset, session: Session, sectionId: string | null) =>
  both(session, ['ai.reports', 'attendance.view', 'results.view'], sectionOf(data, sectionId));

const needs: Record<AiTool, Permission> = {
  question_paper: 'ai.questions',
  lesson_plan: 'ai.lessons',
  guardian_report: 'ai.reports',
  management_report: 'ai.assistant',
  assistant: 'ai.assistant',
};
export const mayUse = (session: Session, tool: AiTool) => can(session, needs[tool]);

export const anyTool: readonly Permission[] = [
  'ai.questions',
  'ai.lessons',
  'ai.insights',
  'ai.support',
  'ai.reports',
  'ai.assistant',
  'ai.configure',
];

/** The part of the school a permission covers, as one word to compare later. */
export const reachOf = (session: Session, permissions: readonly Permission[]) =>
  JSON.stringify(
    permissions.map((permission) =>
      scopesOf(session, permission)
        .map((scope) => JSON.stringify(scope))
        .sort(),
    ),
  );
