import { http, HttpResponse } from 'msw';
import type { AiCourse, AiOptions, NamedRef, Session } from '@/api/types';
import { addMarks } from '@/platform/ai/paper-plan';
import { lengthOf } from '@/shared/school-time';
import { today } from '../../clock';
import {
  anyTool,
  reachesPaper,
  seesInsights,
  seesSupport,
  writesLessons,
  writesQuestions,
  writesReports,
} from '../../data/ai/access';
import { hasPractical, syllabusOf } from '../../data/ai/questions';
import { insightsOf, supportOf } from '../../data/ai/records';
import { publishedSchedule, seesExam } from '../../data/examinations';
import { rosterOn, studentRef } from '../../data/registers';
import { personRef, sectionRef, subjectRef } from '../../data/schedule';
import { classRef } from '../../data/students';
import type { Dataset } from '../../data/types';
import { filtersOf } from '../../filters';
import { fieldsProblem, outOfScope, queryOf, url } from '../../http';
import type { Fields } from '../../rules/academics';
import { coursesOf } from '../../rules/scheduling';
import { periodProblem } from './checks';
import { beginAi } from './engine';

function coursesFor(data: Dataset) {
  const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
  const sections = data.sections.filter((row) => row.status === 'active' && years.has(row.yearId));
  return sections.flatMap((section) =>
    coursesOf(data, section.id).map((course) => ({ section, ...course })),
  );
}

const inOrder = (a: NamedRef, b: NamedRef) =>
  a.name.en.localeCompare(b.name.en, 'en', { numeric: true });

function optionsFor(data: Dataset, session: Session): AiOptions {
  const all = coursesFor(data);
  const courses = all
    .map(({ section, subjectId, teacherIds }): AiCourse => {
      const chapters = syllabusOf(data, section.classId, subjectId, section.yearId)?.chapters ?? [];
      return {
        section: sectionRef(data, section.id),
        class: classRef(data, section.classId),
        subject: subjectRef(data, subjectId),
        practical: hasPractical(chapters),
        teachers: teacherIds.map((id) => personRef(data, id)),
        forQuestions: writesQuestions(session, section, subjectId),
        forLessons: writesLessons(session, section, subjectId),
        chapters: chapters.map(({ id, title, topics }) => ({
          id,
          title,
          topics: topics.map((topic) => ({ id: topic.id, title: topic.title })),
        })),
      };
    })
    .filter((course) => course.forQuestions || course.forLessons)
    .sort((a, b) => inOrder(a.section, b.section) || inOrder(a.subject, b.subject));

  const exams = courses.some((course) => course.forQuestions)
    ? data.exams
        .filter((row) => !row.cancelled && seesExam(data, session, row))
        .map((row) => ({
          id: row.id,
          name: row.config.name,
          subjects: row.config.subjects
            .filter((subject) => reachesPaper(data, session, subject))
            .map((subject) => {
              const sitting = publishedSchedule(row)?.sessions.find(
                (item) => item.examSubjectId === subject.id,
              );
              return {
                id: subject.id,
                subjectId: subject.subjectId,
                classId: subject.classId,
                minutes: sitting ? lengthOf(sitting) : null,
                marks: addMarks(
                  subject.components
                    .filter(({ kind }) => kind === 'theory' || kind === 'mcq')
                    .map(({ maxMarks }) => maxMarks),
                ),
              };
            }),
        }))
        .filter((row) => row.subjects.length > 0)
    : [];

  const sections = [...new Map(all.map(({ section }) => [section.id, section])).values()];
  const refs = (sees: (id: string) => boolean) =>
    sections
      .filter(({ id }) => sees(id))
      .map(({ id }) => sectionRef(data, id))
      .sort(inOrder);
  const taught = (sectionId: string) => all.filter(({ section }) => section.id === sectionId);
  return {
    today: today(),
    courses,
    examTypes: data.examTypes.map(({ id, name }) => ({ id, name })),
    exams,
    insights: refs((id) =>
      taught(id).some(({ subjectId }) => seesInsights(data, session, id, subjectId)),
    ).map((section) => ({
      section,
      whole: seesInsights(data, session, section.id),
      subjects: taught(section.id)
        .filter(({ subjectId }) => seesInsights(data, session, section.id, subjectId))
        .map(({ subjectId }) => subjectRef(data, subjectId))
        .sort(inOrder),
    })),
    support: refs((id) => seesSupport(data, session, id)),
    reports: refs((id) => writesReports(data, session, id)).map((section) => ({
      section,
      students: rosterOn(data, section.id, today()).map(({ studentId, roll }) => {
        const { id, name } = studentRef(data, studentId, roll);
        return { id, name, roll };
      }),
    })),
  };
}

/** Class and period of a question. Nothing missing is guessed. */
function placeOf(request: Request) {
  const wrong = filtersOf(request, {}, ['from', 'to']);
  if (wrong) return wrong;
  const params = queryOf(request);
  const fields: Fields = {};
  for (const key of ['sectionId', 'from', 'to']) if (!params.get(key)) fields[key] = 'required';
  if (Object.keys(fields).length > 0) return fieldsProblem(fields);
  const [from, to] = [params.get('from')!, params.get('to')!];
  return (
    periodProblem(from, to) ?? {
      sectionId: params.get('sectionId')!,
      subjectId: params.get('subjectId') || null,
      from,
      to,
    }
  );
}

export const aiRecordHandlers = [
  http.get(url('/ai/options'), async (info) => {
    const context = await beginAi(info, anyTool);
    if (context instanceof Response) return context;
    return HttpResponse.json(optionsFor(context.read(), context.session));
  }),

  http.get(url('/ai/insights'), async (info) => {
    const context = await beginAi(info, ['ai.insights']);
    if (context instanceof Response) return context;
    const place = placeOf(info.request);
    if (place instanceof Response) return place;
    const data = context.read();
    const { sectionId, subjectId } = place;
    if (!seesInsights(data, context.session, sectionId, subjectId ?? undefined)) {
      return outOfScope();
    }
    const taught = coursesOf(data, sectionId).some((course) => course.subjectId === subjectId);
    if (subjectId && !taught) return fieldsProblem({ subjectId: 'not_planned' });
    const found = insightsOf(data, context.session, place);
    return HttpResponse.json(
      context.empty ? { ...found, insights: [], trend: [], subjects: [] } : found,
    );
  }),

  http.get(url('/ai/support'), async (info) => {
    const context = await beginAi(info, ['ai.support']);
    if (context instanceof Response) return context;
    const place = placeOf(info.request);
    if (place instanceof Response) return place;
    const data = context.read();
    if (!seesSupport(data, context.session, place.sectionId)) return outOfScope();
    const found = supportOf(data, context.session, place);
    return HttpResponse.json(context.empty ? { ...found, students: [] } : found);
  }),
];
