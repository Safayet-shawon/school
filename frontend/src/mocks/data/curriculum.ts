import type {
  ChapterProgress,
  ChapterRef,
  Curriculum,
  SectionProgress,
  Session,
  SyllabusChapter,
  SyllabusProgress,
} from '@/api/types';
import { scopesOf } from '@/platform/access/permissions';
import { coversScope } from '@/platform/access/scopes';
import { today } from '../clock';
import { sectionsOf } from '../rules/academics';
import { yearClosed } from './links';
import { actorName } from './names';
import { reachesCourse, sectionBy, sectionRef, subjectRef } from './schedule';
import { classRef } from './students';
import type { CurriculumRow, Dataset } from './types';

/** One subject of one class in one year. */
export type Course = Pick<CurriculumRow, 'yearId' | 'classId' | 'subjectId'>;

export const sameCourse = (a: Course, b: Course) =>
  a.yearId === b.yearId && a.classId === b.classId && a.subjectId === b.subjectId;

export const versionsOf = (data: Dataset, course: Course) =>
  data.curriculums.filter((row) => sameCourse(row, course)).sort((a, b) => b.revision - a.revision);

export const approvedOf = (data: Dataset, course: Course) =>
  versionsOf(data, course).find((row) => row.status === 'approved');

/** The sections that take the subject, from its subject plan. */
export function courseSections(data: Dataset, course: Course) {
  const ids = new Set(
    data.mappings
      .filter((row) => row.status === 'active' && sameCourse(row, course))
      .flatMap((row) => sectionsOf(data, row).map((section) => section.id)),
  );
  return data.sections.filter((row) => ids.has(row.id) && row.status === 'active');
}

/** A syllabus counts for the whole class, so changing it needs the whole class. */
const holdsClass = (
  data: Dataset,
  session: Session,
  permission: 'curriculum.manage' | 'curriculum.approve',
  { classId }: Course,
) =>
  coversScope(
    scopesOf(session, permission),
    { kind: 'classes', classIds: [classId] },
    data.sections,
  );

export const mayWrite = (data: Dataset, session: Session, course: Course) =>
  holdsClass(data, session, 'curriculum.manage', course);
export const mayApprove = (data: Dataset, session: Session, course: Course) =>
  holdsClass(data, session, 'curriculum.approve', course);

/** The sections of a subject whose progress this person may read. */
export const seenSections = (data: Dataset, session: Session, course: Course) =>
  courseSections(data, course).filter((section) =>
    reachesCourse(session, 'curriculum.view', section, course.subjectId),
  );

export function seesCurriculum(data: Dataset, session: Session, row: CurriculumRow) {
  if (mayWrite(data, session, row) || mayApprove(data, session, row)) return true;
  return row.status !== 'draft' && seenSections(data, session, row).length > 0;
}

export const linesOf = (data: Dataset, sectionId: string, chapterId: string) =>
  data.progress.find((row) => row.sectionId === sectionId && row.chapterId === chapterId)?.lines ??
  [];

/**
 * How far a section has come, from its own progress lines. A completed chapter counts
 * in full. Any other counts the lessons taught, at most the lessons planned for it.
 */
export function progressOf(
  data: Dataset,
  sectionId: string,
  chapters: readonly SyllabusChapter[],
): SectionProgress {
  let planned = 0;
  let done = 0;
  let due = 0;
  let completed = 0;
  let behind = 0;
  for (const chapter of chapters) {
    const last = linesOf(data, sectionId, chapter.id).at(-1);
    const finished = last?.status === 'completed';
    planned += chapter.plannedLessons;
    done += finished
      ? chapter.plannedLessons
      : Math.min(last?.lessonsTaught ?? 0, chapter.plannedLessons);
    if (finished) completed += 1;
    if (chapter.targetDate < today()) {
      due += chapter.plannedLessons;
      if (!finished) behind += 1;
    }
  }
  const share = (value: number) => (planned === 0 ? 0 : Math.round((value / planned) * 100));
  return {
    section: sectionRef(data, sectionId),
    percent: share(done),
    expected: share(due),
    completed,
    pending: chapters.length - completed,
    behind,
  };
}

export function curriculumView(data: Dataset, session: Session, row: CurriculumRow): Curriculum {
  const closed = yearClosed(data, row.yearId);
  const [writes, approves] = [mayWrite(data, session, row), mayApprove(data, session, row)];
  const versions = versionsOf(data, row);
  const actions: Curriculum['actions'] = [];
  if (!closed && row.status === 'draft') {
    if (writes) actions.push('edit');
    if (approves) actions.push('approve');
    if (writes) actions.push('discard');
  }
  if (
    !closed &&
    row.status === 'approved' &&
    writes &&
    versions.every((item) => item.status !== 'draft')
  ) {
    actions.push('revise');
  }
  return {
    id: row.id,
    version: row.version,
    yearId: row.yearId,
    class: classRef(data, row.classId),
    subject: subjectRef(data, row.subjectId),
    status: row.status,
    revision: row.revision,
    chapters: row.chapters,
    sections: seenSections(data, session, row).map((section) =>
      progressOf(data, section.id, row.chapters),
    ),
    versions: versions
      .filter((item) => seesCurriculum(data, session, item))
      .map(({ id, revision, status, approvedAt }) => ({ id, revision, status, approvedAt })),
    approvedBy: row.approvedById ? actorName(data, row.approvedById) : null,
    approvedAt: row.approvedAt,
    note: row.note,
    updatedAt: row.updatedAt,
    actions,
  };
}

export function progressView(
  data: Dataset,
  session: Session,
  row: CurriculumRow,
  sectionId: string,
): SyllabusProgress {
  return {
    curriculumId: row.id,
    summary: progressOf(data, sectionId, row.chapters),
    chapters: row.chapters.map((chapter): ChapterProgress => {
      const lines = linesOf(data, sectionId, chapter.id);
      const last = lines.at(-1);
      return {
        chapterId: chapter.id,
        version: lines.length,
        status: last?.status ?? 'not_started',
        topicIds: last?.topicIds ?? [],
        lessonsTaught: last?.lessonsTaught ?? 0,
        history: lines
          .map(({ byId, ...line }) => ({ ...line, by: actorName(data, byId) }))
          .reverse(),
      };
    }),
    mayUpdate:
      row.status === 'approved' &&
      !yearClosed(data, row.yearId) &&
      reachesCourse(session, 'curriculum.progress', sectionBy(data, sectionId), row.subjectId),
  };
}

/** A chapter as a plan names it, from the version it was chosen from. */
export function chapterOf(data: Dataset, curriculumId: string | null, chapterId: string | null) {
  return data.curriculums
    .find((row) => row.id === curriculumId)
    ?.chapters.find((chapter) => chapter.id === chapterId);
}

export function chapterRef(
  data: Dataset,
  curriculumId: string | null,
  chapterId: string | null,
): ChapterRef | null {
  const chapter = chapterOf(data, curriculumId, chapterId);
  return chapter && curriculumId ? { curriculumId, id: chapter.id, title: chapter.title } : null;
}
