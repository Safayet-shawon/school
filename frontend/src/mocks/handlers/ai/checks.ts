import type { AiLessonConfig, AiPaperConfig, AiReportConfig, Session } from '@/api/types';
import { aiLimits, planProblems } from '@/platform/ai/paper-plan';
import { daysBetween } from '@/shared/school-time';
import { today } from '../../clock';
import { reachesPaper, writesLessons, writesQuestions, writesReports } from '../../data/ai/access';
import { writeLesson, planFrom } from '../../data/ai/lessons';
import { capacityOf, chaptersOf, hasPractical } from '../../data/ai/questions';
import { reportPeriod } from '../../data/ai/reports';
import type { AiWork } from '../../data/ai/types';
import { examBy, seesExam, subjectOf } from '../../data/examinations';
import { rosterOn } from '../../data/registers';
import { sectionBy } from '../../data/schedule';
import type { Dataset } from '../../data/types';
import { fieldsProblem, outOfScope } from '../../http';
import type { Fields } from '../../rules/academics';
import { checkLessonPlan } from '../planning';

/** Everything asked before a job begins, and again before it is tried once more. */
const answerWith = (fields: Fields) =>
  Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;

export function checkPaper(data: Dataset, session: Session, config: AiPaperConfig) {
  if (!reachesPaper(data, session, config)) return outOfScope();
  const fields: Fields = {};
  const { classId, subjectId } = config;
  const taught = data.mappings.some(
    (row) => row.classId === classId && row.subjectId === subjectId && row.status === 'active',
  );
  if (!taught) fields.subjectId = 'not_taught';
  if (config.sectionId !== null) {
    const section = sectionBy(data, config.sectionId);
    const fits = section?.classId === classId && writesQuestions(session, section, subjectId);
    if (!fits) fields.sectionId = 'unknown';
  }
  const chapters = chaptersOf(data, config);
  if (chapters.length < config.chapterIds.length) fields.chapterIds = 'unknown';
  if (config.examTypeId !== null && !data.examTypes.some((row) => row.id === config.examTypeId)) {
    fields.examTypeId = 'unknown';
  }
  if (config.examId !== null || config.examSubjectId !== null) {
    const exam = config.examId === null ? undefined : examBy(data, config.examId);
    const subject = exam && subjectOf(exam, config.examSubjectId ?? '');
    if (!exam || exam.cancelled || !seesExam(data, session, exam)) fields.examId = 'unknown';
    else if (subject?.classId !== classId || subject.subjectId !== subjectId) {
      fields.examSubjectId = 'other_subject';
    }
  }
  Object.assign(fields, planProblems(config, hasPractical(chapters)));
  config.parts.forEach(({ kind, count }, index) => {
    const at = `parts.${index}`;
    if (!fields[`${at}.kind`] && !fields.chapterIds && count > capacityOf(chapters, kind)) {
      fields[`${at}.count`] = 'not_enough';
    }
  });
  return answerWith(fields);
}

export function checkLesson(data: Dataset, session: Session, config: AiLessonConfig) {
  const section = sectionBy(data, config.sectionId);
  if (!section || !writesLessons(session, section, config.subjectId)) return outOfScope();
  // The plan has to be possible among the lesson plans, so their rules are asked at once.
  const plan = checkLessonPlan(
    data,
    session,
    planFrom({ config, content: writeLesson(data, config, 0) }),
  );
  return plan instanceof Response ? plan : null;
}

export function checkReport(data: Dataset, session: Session, config: AiReportConfig) {
  if (!writesReports(data, session, config.sectionId)) return outOfScope();
  if (config.on > today()) return fieldsProblem({ on: 'future' });
  const { to } = reportPeriod(data, config);
  const roster = new Set(rosterOn(data, config.sectionId, to).map((row) => row.studentId));
  return config.studentIds.some((id) => !roster.has(id))
    ? fieldsProblem({ studentIds: 'unknown' })
    : null;
}

export function checkWork(data: Dataset, session: Session, work: AiWork) {
  if (work.kind !== 'generation') return null;
  if (work.tool === 'question_paper') return checkPaper(data, session, work.config);
  if (work.tool === 'lesson_plan') return checkLesson(data, session, work.config);
  return checkReport(data, session, work.config);
}

/** A period that has begun, in the right order, and no longer than the rules can read. */
export function periodProblem(from: string, to: string) {
  if (from > to) return fieldsProblem({ to: 'range' });
  if (to > today()) return fieldsProblem({ to: 'future' });
  return daysBetween(from, to).length > aiLimits.days ? fieldsProblem({ to: 'too_long' }) : null;
}
