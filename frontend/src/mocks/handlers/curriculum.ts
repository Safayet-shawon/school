import { http, HttpResponse } from 'msw';
import type {
  CurriculumApproval,
  CurriculumCreate,
  CurriculumPlan,
  CurriculumUpdate,
  ProgressInput,
  ProgressStatus,
  SyllabusChapter,
} from '@/api/types';
import { isCalendarDay } from '@/shared/calendar-day';
import { clock } from '../clock';
import { audit } from '../data/audit';
import {
  approvedOf,
  courseSections,
  curriculumView,
  linesOf,
  mayApprove,
  mayWrite,
  progressOf,
  progressView,
  sameCourse,
  seenSections,
  seesCurriculum,
  versionsOf,
  type Course,
} from '../data/curriculum';
import { yearClosed } from '../data/links';
import { mappingName, plain } from '../data/names';
import { reachesCourse, sectionRef, subjectRef } from '../data/schedule';
import { classRef } from '../data/students';
import type { CurriculumRow, Dataset } from '../data/types';
import {
  bodyOf,
  fieldsProblem,
  missing,
  nextId,
  open,
  outOfScope,
  problem,
  queryOf,
  reasonOf,
  stale,
  url,
  type Context,
} from '../http';
import { checkText, type Fields } from '../rules/academics';

const scoped = { everywhere: false };
const locked = () => problem(409, 'record_locked', 'This academic year is closed');

function find(context: Context, data: Dataset, id: unknown) {
  const row = data.curriculums.find((item) => item.id === id);
  return row && seesCurriculum(data, context.session, row) ? row : undefined;
}

/** Checks the chapters, and keeps the IDs that earlier versions already use. */
function chaptersFrom(data: Dataset, row: CurriculumRow, sent: unknown) {
  const fields: Fields = {};
  if (!Array.isArray(sent) || sent.length > 60) {
    return { chapters: [], fields: { chapters: 'required' } as Fields };
  }
  const terms = data.terms.filter((term) => term.yearId === row.yearId);
  const known = new Set(
    versionsOf(data, row).flatMap((item) =>
      item.chapters.flatMap((chapter) => [chapter.id, ...chapter.topics.map((topic) => topic.id)]),
    ),
  );
  const used = new Set<string>();
  const idFor = (id: unknown, prefix: string) => {
    const kept = typeof id === 'string' && known.has(id) && !used.has(id);
    const own = kept ? id : nextId(data, prefix);
    used.add(own);
    return own;
  };
  const words = (value: SyllabusChapter['title'] | undefined) => ({
    en: String(value?.en ?? '').trim(),
    bn: String(value?.bn ?? '').trim(),
  });
  const chapters = (sent as SyllabusChapter[]).map((chapter, index): SyllabusChapter => {
    const at = `chapters.${index}`;
    const title = words(chapter.title);
    checkText(fields, `${at}.title`, title);
    const term = terms.find((item) => item.id === chapter.termId);
    if (!term) fields[`${at}.termId`] = 'required';
    if (!isCalendarDay(chapter.targetDate)) fields[`${at}.targetDate`] = 'required';
    else if (term && (chapter.targetDate < term.startsOn || chapter.targetDate > term.endsOn)) {
      fields[`${at}.targetDate`] = 'outside_term';
    }
    const { plannedLessons } = chapter;
    if (!Number.isInteger(plannedLessons) || plannedLessons < 1 || plannedLessons > 100) {
      fields[`${at}.plannedLessons`] = 'number';
    }
    const topics = (Array.isArray(chapter.topics) ? chapter.topics : []).slice(0, 40);
    return {
      id: idFor(chapter.id, 'chp'),
      termId: chapter.termId,
      title,
      objectives: String(chapter.objectives ?? '')
        .trim()
        .slice(0, 1000),
      topics: topics.map((topic, number) => {
        const name = words(topic.title);
        checkText(fields, `${at}.topics.${number}.title`, name);
        return { id: idFor(topic.id, 'top'), title: name };
      }),
      plannedLessons,
      targetDate: chapter.targetDate,
    };
  });
  return { chapters, fields };
}

const versions = [
  http.get(url('/curriculums'), async (info) => {
    const context = await open(info, 'curriculum.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const { session } = context;
    const params = queryOf(info.request);
    const courses: Course[] = [];
    for (const row of [
      ...data.mappings.filter((item) => item.status === 'active'),
      ...data.curriculums,
    ]) {
      const wanted = (['yearId', 'classId', 'subjectId'] as const).every(
        (key) => !params.get(key) || row[key] === params.get(key),
      );
      if (wanted && !courses.some((item) => sameCourse(item, row))) courses.push(row);
    }
    const level = (id: string) => data.classes.find((row) => row.id === id)?.level ?? 0;
    const code = (id: string) => data.subjects.find((row) => row.id === id)?.code ?? '';
    const plans = courses
      .sort(
        (a, b) =>
          level(a.classId) - level(b.classId) || code(a.subjectId).localeCompare(code(b.subjectId)),
      )
      .flatMap((course): CurriculumPlan[] => {
        const writes = mayWrite(data, session, course);
        const makes = writes || mayApprove(data, session, course);
        const sections = seenSections(data, session, course);
        if (sections.length === 0 && !makes) return [];
        const approved = approvedOf(data, course);
        const draft = versionsOf(data, course).find((row) => row.status === 'draft');
        return [
          {
            yearId: course.yearId,
            class: classRef(data, course.classId),
            subject: subjectRef(data, course.subjectId),
            approved: approved
              ? {
                  id: approved.id,
                  revision: approved.revision,
                  chapters: approved.chapters.length,
                  lessons: approved.chapters.reduce((sum, item) => sum + item.plannedLessons, 0),
                }
              : null,
            draft: draft && makes ? { id: draft.id, revision: draft.revision } : null,
            sections: approved
              ? sections.map((section) => progressOf(data, section.id, approved.chapters))
              : [],
            mayStart: writes && !draft && !yearClosed(data, course.yearId),
          },
        ];
      });
    return HttpResponse.json(context.empty ? [] : plans);
  }),

  http.post(url('/curriculums'), async (info) => {
    const context = await open(info, 'curriculum.manage', scoped);
    if (context instanceof Response) return context;
    const { yearId, classId, subjectId } = await bodyOf<CurriculumCreate>(info.request);
    const course = { yearId, classId, subjectId };
    return context.change((data) => {
      if (!mayWrite(data, context.session, course)) return outOfScope();
      if (yearClosed(data, yearId)) return locked();
      if (courseSections(data, course).length === 0) {
        return fieldsProblem({ subjectId: 'not_planned' });
      }
      const before = versionsOf(data, course);
      if (before.some((row) => row.status === 'draft')) {
        return problem(409, 'conflict', 'A draft is already open', { subjectId: 'draft_exists' });
      }
      const source = before.find((row) => row.status === 'approved');
      const row: CurriculumRow = {
        id: nextId(data, 'syl'),
        version: 1,
        ...course,
        status: 'draft',
        revision: (before[0]?.revision ?? 0) + 1,
        // The chapters keep their IDs, so the progress made so far stays with them.
        chapters: structuredClone(source?.chapters ?? []),
        approvedById: null,
        approvedAt: null,
        note: '',
        updatedAt: clock.now,
      };
      data.curriculums.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'curriculum',
        resourceId: row.id,
        resourceName: mappingName(data, row),
        changes: [{ field: 'revision', before: null, after: plain(String(row.revision)) }],
      });
      return HttpResponse.json(curriculumView(data, context.session, row), { status: 201 });
    });
  }),

  http.get(url('/curriculums/:curriculumId'), async (info) => {
    const context = await open(info, 'curriculum.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = find(context, data, info.params.curriculumId);
    return row ? HttpResponse.json(curriculumView(data, context.session, row)) : missing();
  }),

  http.put(url('/curriculums/:curriculumId'), async (info) => {
    const context = await open(info, 'curriculum.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<CurriculumUpdate>(info.request);
    return context.change((data) => {
      const row = find(context, data, info.params.curriculumId);
      if (!row) return missing();
      if (!mayWrite(data, context.session, row)) return outOfScope();
      if (yearClosed(data, row.yearId)) return locked();
      if (row.version !== body.version) return stale();
      if (row.status !== 'draft') {
        return problem(409, 'conflict', 'Only a draft can be changed', { status: 'not_draft' });
      }
      const { chapters, fields } = chaptersFrom(data, row, body.chapters);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const before = row.chapters.length;
      row.chapters = chapters;
      row.version += 1;
      row.updatedAt = clock.now;
      audit(data, context.session, {
        action: 'updated',
        resource: 'curriculum',
        resourceId: row.id,
        resourceName: mappingName(data, row),
        changes: [
          {
            field: 'chapters',
            before: plain(String(before)),
            after: plain(String(chapters.length)),
          },
        ],
      });
      return HttpResponse.json(curriculumView(data, context.session, row));
    });
  }),

  http.delete(url('/curriculums/:curriculumId'), async (info) => {
    const context = await open(info, 'curriculum.manage', scoped);
    if (context instanceof Response) return context;
    return context.change((data) => {
      const row = find(context, data, info.params.curriculumId);
      if (!row) return missing();
      if (!mayWrite(data, context.session, row)) return outOfScope();
      if (row.status !== 'draft' || yearClosed(data, row.yearId)) {
        return problem(409, 'conflict', 'Only a draft can be discarded', { status: 'not_draft' });
      }
      audit(data, context.session, {
        action: 'deleted',
        resource: 'curriculum',
        resourceId: row.id,
        resourceName: mappingName(data, row),
      });
      data.curriculums.splice(data.curriculums.indexOf(row), 1);
      return new HttpResponse(null, { status: 204 });
    });
  }),

  http.post(url('/curriculums/:curriculumId/approval'), async (info) => {
    const context = await open(info, 'curriculum.approve', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<CurriculumApproval>(info.request);
    return context.change((data) => {
      const row = find(context, data, info.params.curriculumId);
      if (!row) return missing();
      if (!mayApprove(data, context.session, row)) return outOfScope();
      if (yearClosed(data, row.yearId)) return locked();
      if (row.version !== body.version) return stale();
      if (row.status !== 'draft') return problem(409, 'conflict', 'It is not a draft any more');
      if (row.chapters.length === 0) return fieldsProblem({ chapters: 'required' });
      const { fields } = chaptersFrom(data, row, row.chapters);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const before = approvedOf(data, row);
      if (before) {
        before.status = 'superseded';
        before.version += 1;
      }
      row.status = 'approved';
      row.version += 1;
      row.approvedById = context.session.user.id;
      row.approvedAt = clock.now;
      row.updatedAt = clock.now;
      row.note = reasonOf(body.note);
      audit(data, context.session, {
        action: 'verified',
        resource: 'curriculum',
        resourceId: row.id,
        resourceName: mappingName(data, row),
        changes: [
          {
            field: 'revision',
            before: before ? plain(String(before.revision)) : null,
            after: plain(String(row.revision)),
          },
        ],
        reason: row.note,
      });
      return HttpResponse.json(curriculumView(data, context.session, row));
    });
  }),
];

const statuses: readonly ProgressStatus[] = [
  'not_started',
  'in_progress',
  'completed',
  'needs_revision',
];

/** The syllabus and the section together, when the caller may see both. */
function findProgress(
  context: Context,
  data: Dataset,
  curriculumId: unknown,
  sectionId: string | null,
) {
  const row = find(context, data, curriculumId);
  const section = row && courseSections(data, row).find((item) => item.id === sectionId);
  return row && section && reachesCourse(context.session, 'curriculum.view', section, row.subjectId)
    ? { row, section }
    : undefined;
}

const progress = [
  http.get(url('/curriculums/:curriculumId/progress'), async (info) => {
    const context = await open(info, 'curriculum.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const sectionId = queryOf(info.request).get('sectionId');
    const found = findProgress(context, data, info.params.curriculumId, sectionId);
    if (!found) return missing();
    return HttpResponse.json(progressView(data, context.session, found.row, found.section.id));
  }),

  http.post(url('/curriculums/:curriculumId/progress'), async (info) => {
    const context = await open(info, 'curriculum.progress', scoped);
    if (context instanceof Response) return context;
    const body = await bodyOf<ProgressInput>(info.request);
    return context.change((data) => {
      const found = findProgress(context, data, info.params.curriculumId, body.sectionId);
      if (!found) return missing();
      const { row, section } = found;
      if (!reachesCourse(context.session, 'curriculum.progress', section, row.subjectId)) {
        return outOfScope();
      }
      if (yearClosed(data, row.yearId)) return locked();
      if (row.status !== 'approved') {
        return problem(409, 'conflict', 'Only for the approved syllabus', {
          status: 'not_approved',
        });
      }
      const chapter = row.chapters.find((item) => item.id === body.chapterId);
      if (!chapter) return missing();
      if (linesOf(data, section.id, chapter.id).length !== body.version) return stale();

      const fields: Fields = {};
      const topicIds = [...new Set(Array.isArray(body.topicIds) ? body.topicIds : [])];
      const { status, lessonsTaught } = body;
      if (!statuses.includes(status)) fields.status = 'required';
      if (topicIds.some((id) => chapter.topics.every((topic) => topic.id !== id))) {
        fields.topicIds = 'unknown';
      }
      if (!Number.isInteger(lessonsTaught) || lessonsTaught < 0 || lessonsTaught > 200) {
        fields.lessonsTaught = 'number';
      } else if (status === 'not_started' && lessonsTaught > 0) {
        fields.lessonsTaught = 'not_started';
      } else if (status === 'completed' && lessonsTaught === 0) {
        fields.lessonsTaught = 'number';
      }
      if (!fields.topicIds && status === 'completed' && topicIds.length < chapter.topics.length) {
        fields.topicIds = 'topics_left';
      }
      if (!fields.topicIds && status === 'not_started' && topicIds.length > 0) {
        fields.topicIds = 'not_started';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      let saved = data.progress.find(
        (item) => item.sectionId === section.id && item.chapterId === chapter.id,
      );
      if (!saved) {
        saved = { sectionId: section.id, chapterId: chapter.id, lines: [] };
        data.progress.push(saved);
      }
      const before = saved.lines.at(-1)?.status ?? 'not_started';
      saved.lines.push({
        status,
        topicIds,
        lessonsTaught,
        note: reasonOf(body.note),
        byId: context.session.user.id,
        at: clock.now,
        revision: row.revision,
      });
      const name = sectionRef(data, section.id).name;
      audit(data, context.session, {
        action: 'updated',
        resource: 'syllabus_progress',
        resourceId: chapter.id,
        resourceName: {
          en: `${chapter.title.en}, ${name.en}`,
          bn: `${chapter.title.bn}, ${name.bn}`,
        },
        changes: [{ field: 'status', before: plain(before), after: plain(status) }],
      });
      return HttpResponse.json(progressView(data, context.session, row, section.id));
    });
  }),
];

export const curriculumHandlers = [...versions, ...progress];
