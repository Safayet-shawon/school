import { http, HttpResponse } from 'msw';
import type { ClassroomRecordInput, HomeworkFollowUpInput } from '@/api/types';
import { clock } from '../clock';
import { audit } from '../data/audit';
import { approvedOf, chapterOf } from '../data/curriculum';
import { followUpOf, followUpView, mayFollowUp, workRoster } from '../data/follow-up';
import { yearClosed } from '../data/links';
import { plain } from '../data/names';
import { findFacts, reachesLesson, registerName } from '../data/registers';
import { sectionBy, sectionRef } from '../data/schedule';
import {
  classroomView,
  ownClass,
  ownClasses,
  recordOf,
  stageOf,
  teachingDay,
} from '../data/teaching';
import type { ClassroomRecordRow } from '../data/types';
import { fieldsProblem, missing, open, outOfScope, problem, reasonOf, stale, url } from '../http';
import { isTeacher, type Fields } from '../rules/academics';
import { bodyAs } from '../rules/shape';
import { teachingShapes as shapes } from '../rules/teaching-shapes';
import { seesPlan } from './planning';

const scoped = { everywhere: false };
const locked = (reason: string) =>
  problem(409, 'record_locked', 'This academic year is closed', { session: reason });
const notTeaching = () => problem(403, 'forbidden', 'Only for someone who teaches');

const own = [
  http.get(url('/me/teaching-day'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const data = context.read();
    if (!isTeacher(data, context.session.user.id)) return notTeaching();
    const day = teachingDay(data, context.session);
    return HttpResponse.json(
      context.empty
        ? {
            ...day,
            slots: [],
            next: null,
            tasks: [],
            summary: { lessons: 0, completed: 0, pendingAttendance: 0, covers: 0, upcoming: 0 },
          }
        : day,
    );
  }),

  http.get(url('/me/classes'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const data = context.read();
    if (!isTeacher(data, context.session.user.id)) return notTeaching();
    return HttpResponse.json(context.empty ? [] : ownClasses(data, context.session));
  }),

  http.get(url('/me/classes/:sectionId'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const data = context.read();
    if (!isTeacher(data, context.session.user.id)) return notTeaching();
    const found = ownClass(data, context.session, String(info.params.sectionId));
    if (!found) return missing();
    return HttpResponse.json(
      context.empty
        ? { ...found, roster: [], former: [], courses: [], followUp: [], missing: [] }
        : found,
    );
  }),
];

const classroom = [
  http.get(url('/classroom/:lessonId'), async (info) => {
    const context = await open(info, 'planning.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const facts = findFacts(data, String(info.params.lessonId));
    if (!facts || !reachesLesson(data, context.session, 'planning.view', facts)) return missing();
    const view = classroomView(data, context.session, facts);
    return HttpResponse.json(
      context.empty ? { ...view, previous: null, plan: null, homework: [] } : view,
    );
  }),

  http.put(url('/classroom/:lessonId/record'), async (info) => {
    const context = await open(info, 'classroom.record', scoped);
    if (context instanceof Response) return context;
    const body = await bodyAs<ClassroomRecordInput>(info.request, shapes.classroomRecord);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const facts = findFacts(data, String(info.params.lessonId));
      if (!facts || !reachesLesson(data, session, 'planning.view', facts)) return missing();
      if (!reachesLesson(data, session, 'classroom.record', facts)) return outOfScope();
      if (yearClosed(data, facts.yearId)) return locked('year_closed');
      if (facts.gone) {
        return problem(409, 'conflict', 'The lesson was cancelled', { session: 'lesson_gone' });
      }
      const stage = stageOf(facts);
      if (stage === 'upcoming' || stage === 'paused') {
        return problem(409, 'conflict', 'The lesson has not begun', {
          session: stage === 'paused' ? 'paused' : 'not_begun',
        });
      }
      const before = recordOf(data, facts.id);
      if ((before?.version ?? 0) !== body.version) return stale();

      const fields: Fields = {};
      const section = sectionBy(data, facts.sectionId)!;
      // A chapter that was written down keeps the version of the syllabus it came from.
      const curriculumId = !body.chapterId
        ? null
        : before?.chapterId === body.chapterId
          ? before.curriculumId
          : (approvedOf(data, {
              yearId: section.yearId,
              classId: section.classId,
              subjectId: facts.subjectId,
            })?.id ?? null);
      const chapter = chapterOf(data, curriculumId, body.chapterId);
      if (body.chapterId && !chapter) fields.chapterId = 'unknown';
      else if (body.topicIds.some((id) => !chapter?.topics.some((topic) => topic.id === id))) {
        fields.topicIds = 'unknown';
      }
      const taught = body.taught.trim();
      if (body.completed && !taught) fields.taught = 'required';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      const row: ClassroomRecordRow = {
        lessonId: facts.id,
        version: body.version + 1,
        date: facts.date,
        startsAt: facts.startsAt,
        sectionId: facts.sectionId,
        subjectId: facts.subjectId,
        teacherId: before?.teacherId ?? session.user.id,
        curriculumId,
        chapterId: body.chapterId,
        topicIds: body.topicIds,
        taught,
        notes: body.notes.trim(),
        completed: body.completed,
        savedAt: clock.now,
      };
      if (before) Object.assign(before, row);
      else data.classroomRecords.push(row);
      audit(data, session, {
        action: before ? 'updated' : 'created',
        resource: 'classroom_record',
        resourceId: facts.id,
        resourceName: registerName(data, facts),
        changes: [
          {
            field: 'status',
            before: before ? plain(before.completed ? 'completed' : 'open') : null,
            after: plain(row.completed ? 'completed' : 'open'),
          },
        ],
      });
      return HttpResponse.json(classroomView(data, session, facts));
    });
  }),
];

const followUp = [
  http.get(url('/homework/:homeworkId/follow-up'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = data.homework.find((item) => item.id === info.params.homeworkId);
    if (!row || !seesPlan(data, context.session, row)) return missing();
    if (!mayFollowUp(data, context.session, row)) return outOfScope();
    const view = followUpView(data, row);
    return HttpResponse.json(context.empty ? { ...view, students: [] } : view);
  }),

  http.put(url('/homework/:homeworkId/follow-up'), async (info) => {
    const context = await open(info, 'planning.manage', scoped);
    if (context instanceof Response) return context;
    const body = await bodyAs<HomeworkFollowUpInput>(info.request, shapes.followUp);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const row = data.homework.find((item) => item.id === info.params.homeworkId);
      if (!row || !seesPlan(data, session, row)) return missing();
      if (yearClosed(data, sectionBy(data, row.sectionId)!.yearId)) return locked('year_closed');
      if (!mayFollowUp(data, session, row)) return outOfScope();
      const saved = followUpOf(data, row.id);
      if ((saved?.version ?? 0) !== body.version) return stale();

      const roster = new Set(workRoster(data, row).map((item) => item.studentId));
      const fields: Fields = {};
      const seen = new Set<string>();
      body.students.forEach(({ studentId, mark }, index) => {
        const at = `students.${index}`;
        if (!roster.has(studentId)) fields[`${at}.studentId`] = 'not_in_section';
        else if (seen.has(studentId)) fields[`${at}.studentId`] = 'twice';
        seen.add(studentId);
        if (body.reviewed && mark === 'pending') fields[`${at}.mark`] = 'pending';
      });
      if ([...roster].some((id) => !seen.has(id))) fields.students = 'left_out';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      const next = {
        homeworkId: row.id,
        version: body.version + 1,
        reviewed: body.reviewed,
        savedById: session.user.id,
        savedAt: clock.now,
        marks: body.students.map(({ studentId, mark, note }) => ({
          studentId,
          mark,
          note: reasonOf(note),
        })),
      };
      const before = saved?.reviewed ?? false;
      if (saved) Object.assign(saved, next);
      else data.followUps.push(next);
      const section = sectionRef(data, row.sectionId).name;
      audit(data, session, {
        action: 'updated',
        resource: 'homework_follow_up',
        resourceId: row.id,
        resourceName: { en: `${row.title}, ${section.en}`, bn: `${row.title}, ${section.bn}` },
        changes:
          before === next.reviewed
            ? []
            : [
                {
                  field: 'status',
                  before: plain(before ? 'reviewed' : 'open'),
                  after: plain(next.reviewed ? 'reviewed' : 'open'),
                },
              ],
      });
      return HttpResponse.json(followUpView(data, row));
    });
  }),
];

export const teachingHandlers = [...own, ...classroom, ...followUp];
