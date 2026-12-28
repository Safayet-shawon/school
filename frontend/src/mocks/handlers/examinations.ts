import { http, HttpResponse } from 'msw';
import type {
  ExamConfig,
  ExamInput,
  ExamNoteCommand,
  ExamOptions,
  ExamOverview,
  ExamReasonCommand,
  ExamScheduleInput,
  ExamStage,
  ExamType,
  ExamTypeInput,
  ExamUpdate,
  ExamWorkKind,
  Session,
} from '@/api/types';
import { can, canEverywhere } from '@/platform/access/permissions';
import { today } from '../clock';
import { audit } from '../data/audit';
import { approvalRefusal } from '../data/exam-marks';
import { correctionView, seesCorrection } from '../data/exam-results';
import { candidates, cardBlock, clearanceOf, isActiveDuty, openPlaces } from '../data/exam-rooms';
import type { ExamRow } from '../data/exam-types';
import {
  addExamEvent,
  bySessionTime,
  configProblems,
  examDetail,
  examPolicy,
  examSummary,
  historyOf,
  mappingReaches,
  marksDateProblems,
  openRegisters,
  publishedSchedule,
  registersOf,
  scheduleConflicts,
  scheduleItem,
  seesExam,
  stageOf,
  subjectOf,
  tellAbout,
} from '../data/examinations';
import { yearClosed } from '../data/links';
import { plain } from '../data/names';
import { currentPolicy } from '../data/policies';
import { reachesCourse, sectionBy, sectionRef, subjectRef } from '../data/schedule';
import { seated } from '../data/students';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import {
  fieldsProblem,
  missing,
  nextId,
  open,
  paginate,
  queryOf,
  reasonNeeded,
  stale,
  url,
} from '../http';
import { examShapes as shapes } from '../rules/exam-shapes';
import { bodyAs } from '../rules/shape';
import { command, creation } from './exam-commands';

const scoped = { everywhere: false };
export const stages: readonly ExamStage[] = [
  'draft',
  'scheduled',
  'marks_entry',
  'verification',
  'approval',
  'ready',
  'published',
  'cancelled',
];

export const visibleExam = (data: Dataset, session: Session, { examId }: Record<string, string>) =>
  data.exams.find((row) => row.id === examId && seesExam(data, session, row));

const manages = (session: Session) => canEverywhere(session, 'exams.manage');
const configOf = (body: ExamInput | ExamUpdate): ExamConfig => {
  const config: Partial<ExamUpdate> = { ...body };
  delete config.submissionKey;
  delete config.version;
  return config as ExamConfig;
};

const examAudit = (
  data: Dataset,
  session: Session,
  row: ExamRow,
  action: Parameters<typeof audit>[2]['action'],
  more: Partial<Parameters<typeof audit>[2]> = {},
) =>
  audit(data, session, {
    action,
    resource: 'examination',
    resourceId: row.id,
    resourceName: row.config.name,
    ...more,
  });

/* --------------------------------------------------------------- Overview */

function workOf(data: Dataset, session: Session, exams: readonly ExamRow[]) {
  const work: ExamOverview['work'] = [];
  const add = (kind: ExamWorkKind, count: number, row: ExamRow | null) => {
    if (count > 0) {
      work.push({ kind, count, exam: row && { id: row.id, name: row.config.name } });
    }
  };
  const holds = (permission: Parameters<typeof canEverywhere>[1]) =>
    canEverywhere(session, permission);
  for (const row of exams) {
    const stage = stageOf(data, row);
    if (stage === 'cancelled') continue;
    const registers = registersOf(data, row.id);
    const inState = (...states: string[]) =>
      registers.filter((item) => states.includes(item.state)).length;
    if (stage === 'draft') {
      if (holds('exams.manage') && row.sessions.length === 0) add('configure', 1, row);
      else if (holds('exams.publish')) add('schedule', 1, row);
      continue;
    }
    if (holds('marks.verify') && today() >= row.config.marksOpenOn && stage !== 'published') {
      add('missing_marks', inState('not_started', 'draft'), row);
      add('verification', inState('submitted'), row);
    }
    if (can(session, 'marks.approve')) {
      add(
        'approval',
        registers.filter((item) => approvalRefusal(data, session, item) === null).length,
        row,
      );
    }
    if (stage === 'ready' && holds('results.publish')) add('publication', 1, row);
    if (row.config.endsOn < today()) continue;
    const sessions = (publishedSchedule(row)?.sessions ?? []).filter(
      (item) => item.date >= today(),
    );
    if (holds('seating.manage')) {
      const seatedSessions = data.seating.filter(
        (plan) => plan.examId === row.id && plan.published.length > 0,
      );
      add(
        'seating',
        sessions.filter(
          (item) =>
            item.roomIds.length > 0 && !seatedSessions.some((plan) => plan.sessionId === item.id),
        ).length,
        row,
      );
    }
    if (holds('invigilation.manage')) add('invigilators', openPlaces(data, row), row);
    if (holds('admit_cards.manage')) {
      const everybody = candidates(data, row);
      const cards = new Set(
        data.admitCards.filter((card) => card.examId === row.id).map((card) => card.studentId),
      );
      add(
        'admit_cards',
        everybody.filter(
          ({ studentId }) => !cards.has(studentId) && cardBlock(data, row, studentId) === null,
        ).length,
        row,
      );
      add(
        'clearance',
        everybody.filter(({ studentId }) =>
          ['review_required', 'decision_pending'].includes(clearanceOf(data, studentId)),
        ).length,
        row,
      );
    }
  }
  if (can(session, 'result_corrections.decide')) {
    add(
      'corrections',
      data.resultCorrections.filter(
        (row) =>
          row.status === 'requested' &&
          seesCorrection(data, session, row) &&
          correctionView(data, session, row).mayDecide,
      ).length,
      null,
    );
  }
  // How many papers wait, and nothing about which.
  if (holds('papers.review')) {
    add(
      'papers',
      data.papers.filter((row) => row.status === 'in_review' && row.authorId !== session.user.id)
        .length,
      null,
    );
  }
  return work;
}

const newestFirst = (a: ExamRow, b: ExamRow) =>
  b.config.startsOn.localeCompare(a.config.startsOn) || b.reference.localeCompare(a.reference);

/* ------------------------------------------------------------------ Setup */

function optionsOf(data: Dataset): ExamOptions {
  const years = data.years.filter((row) => !yearClosed(data, row.id));
  const open = new Set(years.map((row) => row.id));
  const live = <T extends { status: string }>(rows: readonly T[]) =>
    rows.filter((row) => row.status === 'active');
  const named = ({ id, name }: Pick<ExamType, 'id' | 'name'>) => ({ id, name });
  const sections = live(data.sections).filter((row) => open.has(row.yearId));
  const subjects = new Map<string, ExamOptions['subjects'][number]>();
  for (const plan of live(data.mappings).filter((row) => open.has(row.yearId))) {
    const subject = data.subjects.find((row) => row.id === plan.subjectId)!;
    const reached = sections
      .filter(
        (row) =>
          row.yearId === plan.yearId && row.classId === plan.classId && mappingReaches(plan, row),
      )
      .map((row) => row.id);
    const key = `${plan.yearId} ${plan.classId} ${plan.subjectId}`;
    const known = subjects.get(key);
    subjects.set(key, {
      yearId: plan.yearId,
      classId: plan.classId,
      subject: subjectRef(data, plan.subjectId),
      sectionIds: [...new Set([...(known?.sectionIds ?? []), ...reached])],
      optional: plan.requirement !== 'compulsory',
      theoryMarks: subject.theoryMarks,
      practicalMarks: subject.practicalMarks,
    });
  }
  return {
    today: today(),
    types: data.examTypes,
    years: years.map(({ id, name, startsOn, endsOn }) => ({ id, name, startsOn, endsOn })),
    terms: live(data.terms)
      .filter((row) => open.has(row.yearId))
      .map(({ id, name, yearId }) => ({ id, name, yearId })),
    sections: sections.map(({ id, yearId, classId, groupId, shiftId, campusId }) => ({
      id,
      name: sectionRef(data, id).name,
      yearId,
      classId,
      groupId,
      shiftId,
      campusId,
      students: seated(data, id).length,
    })),
    classes: live(data.classes).map(named),
    groups: live(data.groups).map(named),
    shifts: live(data.shifts).map(({ id, name, startsAt, endsAt }) => ({
      id,
      name,
      startsAt,
      endsAt,
    })),
    campuses: live(data.campuses).map(named),
    subjects: [...subjects.values()],
    chapters: [
      // A plan in revision repeats the chapters of the approved one, under the same ID.
      ...new Map(
        data.curriculums
          .filter((row) => open.has(row.yearId) && row.status !== 'superseded')
          .flatMap((row) =>
            row.chapters.map(({ id, title }) => ({
              id,
              name: title,
              classId: row.classId,
              subjectId: row.subjectId,
            })),
          )
          .map((item) => [item.id, item]),
      ).values(),
    ],
    rooms: live(data.rooms)
      .filter((row) => row.availability === 'available')
      .map(({ id, name, capacity }) => ({ id, name, capacity })),
    // The revision in force now and any that starts later. Each applies from its own date.
    policies: data.policies.grading
      .filter(
        (row) =>
          row.effectiveFrom > today() ||
          row.revision === currentPolicy(data, 'grading', today()).revision,
      )
      .flatMap((row) =>
        (row.grading?.templates ?? []).flatMap(
          (template) =>
            examPolicy(data, { gradingRevision: row.revision, templateId: template.id }) ?? [],
        ),
      ),
  };
}

const typeProblems = (data: Dataset, body: ExamTypeInput, id: string | null) => {
  const taken = data.examTypes.some(
    (row) =>
      row.id !== id && row.name.en.trim().toLowerCase() === body.name.en.trim().toLowerCase(),
  );
  return taken ? fieldsProblem({ name: 'duplicate' }) : null;
};
const typeOf = ({ name, category, active }: ExamTypeInput) => ({
  name: { en: name.en.trim(), bn: name.bn.trim() },
  category,
  active,
});

/** What may still change once other people rely on the schedule. */
const free = ['name', 'marksOpenOn', 'marksCloseOn', 'invigilatorsPerRoom'];

function lockedChanges(row: ExamRow, next: ExamConfig) {
  return Object.fromEntries(
    (Object.keys(row.config) as (keyof ExamConfig)[])
      .filter(
        (key) =>
          !free.includes(key) && JSON.stringify(row.config[key]) !== JSON.stringify(next[key]),
      )
      .map((key) => [key, 'locked']),
  );
}

const stillOpen = ({ row }: { row: ExamRow }) =>
  row.cancelled
    ? { fields: { exam: 'cancelled' } }
    : row.results.length > 0
      ? { locked: true, fields: { exam: 'published' } }
      : null;

const allowed =
  (permission: Parameters<typeof canEverywhere>[1]) =>
  (work: { data: Dataset; session: Session; row: ExamRow }) => {
    if (!canEverywhere(work.session, permission)) return { scope: true as const };
    if (yearClosed(work.data, work.row.config.yearId)) {
      return { locked: true, fields: { exam: 'year_closed' } };
    }
    return stillOpen(work);
  };

const detail = ({ data, session, row }: { data: Dataset; session: Session; row: ExamRow }) =>
  examDetail(data, session, row);

export const examinationHandlers = [
  http.get(url('/examinations/overview'), async (info) => {
    const context = await open(info, 'exams.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const { session } = context;
    const exams = context.empty
      ? []
      : data.exams.filter((row) => seesExam(data, session, row)).sort(newestFirst);
    const revision = currentPolicy(data, 'grading', today());
    const upcoming = exams
      .filter((row) => !row.cancelled)
      .flatMap((row) =>
        (publishedSchedule(row)?.sessions ?? [])
          .filter((item) => item.date >= today())
          .filter(
            (item) =>
              canEverywhere(session, 'exams.view') ||
              item.sectionIds.some((id) =>
                reachesCourse(
                  session,
                  'exams.view',
                  sectionBy(data, id),
                  subjectOf(row, item.examSubjectId)?.subjectId,
                ),
              ),
          )
          .map((item) => scheduleItem(data, row, item)),
      )
      .sort(bySessionTime)
      .slice(0, 6);
    const events = manages(session)
      ? exams.flatMap((row) => [
          ...row.events,
          ...registersOf(data, row.id).flatMap((item) => item.events),
        ])
      : [];
    const holds = (permission: Parameters<typeof canEverywhere>[1]) =>
      canEverywhere(session, permission);
    const body: ExamOverview = {
      today: today(),
      policy: revision.grading?.examinations
        ? { revision: revision.revision, sample: revision.demonstration }
        : null,
      exams: exams.map((row) => examSummary(data, session, row)),
      work: workOf(data, session, exams),
      upcoming,
      activity: historyOf(
        data,
        events.sort((a, b) => a.at.localeCompare(b.at)),
      ).slice(0, 8),
      may: {
        create: holds('exams.manage'),
        verify: holds('marks.verify'),
        approve: can(session, 'marks.approve'),
        publish: holds('results.publish'),
        seating: holds('seating.manage'),
        duties: holds('invigilation.manage'),
        admitCards: holds('admit_cards.manage'),
        papers: can(session, 'papers.manage') || holds('papers.review'),
      },
    };
    return HttpResponse.json(body);
  }),

  http.get(url('/examinations/options'), async (info) => {
    const context = await open(info, 'questions.manage', scoped);
    if (context instanceof Response) return context;
    return HttpResponse.json(optionsOf(context.read()));
  }),

  http.get(url('/examinations/types'), async (info) => {
    const context = await open(info, 'exams.view', scoped);
    if (context instanceof Response) return context;
    return HttpResponse.json(context.read().examTypes);
  }),

  http.post(url('/examinations/types'), async (info) => {
    const context = await open(info, 'exams.manage');
    if (context instanceof Response) return context;
    const body = await bodyAs<ExamTypeInput>(info.request, shapes.type);
    if (body instanceof Response) return body;
    return context.change((data) => {
      const wrong = typeProblems(data, body, null);
      if (wrong) return wrong;
      const row: ExamType = { id: nextId(data, 'ext'), version: 1, ...typeOf(body) };
      data.examTypes.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'exam_type',
        resourceId: row.id,
        resourceName: row.name,
      });
      return HttpResponse.json(row, { status: 201 });
    });
  }),

  http.put(url('/examinations/types/:typeId'), async (info) => {
    const context = await open(info, 'exams.manage');
    if (context instanceof Response) return context;
    const body = await bodyAs<ExamTypeInput>(info.request, shapes.type);
    if (body instanceof Response) return body;
    return context.change((data) => {
      const row = data.examTypes.find((item) => item.id === info.params.typeId);
      if (!row) return missing();
      if (body.version === undefined) return fieldsProblem({ version: 'required' });
      if (body.version !== row.version) return stale();
      const wrong = typeProblems(data, body, row.id);
      if (wrong) return wrong;
      Object.assign(row, typeOf(body), { version: row.version + 1 });
      audit(data, context.session, {
        action: 'updated',
        resource: 'exam_type',
        resourceId: row.id,
        resourceName: row.name,
      });
      return HttpResponse.json(row);
    });
  }),

  http.get(url('/examinations/exams'), async (info) => {
    const context = await open(info, 'exams.view', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(info.request, { stage: stages }, []);
    if (wrong) return wrong;
    const data = context.read();
    const params = queryOf(info.request);
    const wanted = (key: string, values: readonly string[]) =>
      !params.get(key) || values.includes(params.get(key)!);
    const search = params.get('search')?.trim().toLowerCase() ?? '';
    const rows = context.empty
      ? []
      : data.exams
          .filter(
            (row) =>
              seesExam(data, context.session, row) &&
              wanted('stage', [stageOf(data, row)]) &&
              wanted('typeId', [row.config.typeId]) &&
              wanted('yearId', [row.config.yearId]) &&
              wanted(
                'classId',
                row.config.subjects.map((item) => item.classId),
              ) &&
              [row.reference, row.config.name.en, row.config.name.bn]
                .join(' ')
                .toLowerCase()
                .includes(search),
          )
          .sort(newestFirst);
    return HttpResponse.json(
      paginate(
        rows.map((row) => examSummary(data, context.session, row)),
        info.request,
      ),
    );
  }),

  creation<ExamInput, ExamRow>({
    path: '/examinations/exams',
    permission: 'exams.manage',
    shape: shapes.exam,
    find: (data, session, examId) => visibleExam(data, session, { examId }),
    create: ({ data, session, body }) => {
      const config = configOf(body);
      const fields = configProblems(data, config);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const row: ExamRow = {
        id: nextId(data, 'exm'),
        version: 1,
        reference: `EX-${config.startsOn.slice(2, 4)}-${String(data.exams.length + 1).padStart(3, '0')}`,
        config,
        cancelled: false,
        sessions: [],
        schedules: [],
        results: [],
        createdById: session.user.id,
        events: [],
      };
      data.exams.push(row);
      addExamEvent(data, session, row.events, 'created');
      examAudit(data, session, row, 'created');
      return row;
    },
    view: detail,
  }),

  http.get(url('/examinations/exams/:examId'), async (info) => {
    const context = await open(info, 'exams.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = visibleExam(data, context.session, info.params as Record<string, string>);
    return row ? HttpResponse.json(examDetail(data, context.session, row)) : missing();
  }),

  command<ExamUpdate, ExamRow>({
    method: 'put',
    path: '/examinations/exams/:examId',
    permission: 'exams.manage',
    shape: shapes.examUpdate,
    find: visibleExam,
    refusal: allowed('exams.manage'),
    versionOf: (row) => row.version,
    run: ({ data, session, row, body }) => {
      const config = configOf(body);
      const fields =
        row.schedules.length > 0
          ? { ...lockedChanges(row, config), ...marksDateProblems(config) }
          : configProblems(data, config, row);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const changed = (Object.keys(config) as (keyof ExamConfig)[]).filter(
        (key) => JSON.stringify(config[key]) !== JSON.stringify(row.config[key]),
      );
      row.config = config;
      row.version += 1;
      addExamEvent(data, session, row.events, 'updated', changed.join(', '));
      examAudit(data, session, row, 'updated');
    },
    view: detail,
  }),

  command<ExamReasonCommand, ExamRow>({
    path: '/examinations/exams/:examId/cancellation',
    permission: 'exams.manage',
    shape: shapes.reason,
    find: visibleExam,
    refusal: allowed('exams.manage'),
    versionOf: (row) => row.version,
    run: ({ data, session, row, body }) => {
      row.cancelled = true;
      row.version += 1;
      addExamEvent(data, session, row.events, 'cancelled', body.reason.trim());
      examAudit(data, session, row, 'status_changed', {
        reason: body.reason,
        changes: [{ field: 'status', before: null, after: plain('cancelled') }],
      });
      const told = new Set(
        registersOf(data, row.id).flatMap((item) => (item.teacherId ? [item.teacherId] : [])),
      );
      for (const duty of data.duties.filter((item) => item.examId === row.id)) {
        if (!isActiveDuty(duty)) continue;
        if (duty.status === 'published') told.add(duty.staffId);
        duty.status = 'cancelled';
        duty.version += 1;
        addExamEvent(data, session, duty.events, 'cancelled', body.reason.trim());
      }
      if (row.schedules.length > 0) tellStaff(data, row, told, 'cancelled');
    },
    view: detail,
  }),

  command<ExamScheduleInput, ExamRow>({
    method: 'put',
    path: '/examinations/exams/:examId/schedule',
    permission: 'exams.manage',
    shape: shapes.schedule,
    find: visibleExam,
    refusal: allowed('exams.manage'),
    versionOf: (row) => row.version,
    run: ({ data, session, row, body }) => {
      const wrong = sessionProblems(data, body);
      if (wrong) return wrong;
      row.sessions = body.sessions;
      row.version += 1;
      addExamEvent(data, session, row.events, 'schedule_saved');
      audit(data, session, {
        action: 'updated',
        resource: 'exam_schedule',
        resourceId: row.id,
        resourceName: row.config.name,
      });
    },
    view: detail,
  }),

  http.post(url('/examinations/exams/:examId/schedule/check'), async (info) => {
    const context = await open(info, 'exams.manage');
    if (context instanceof Response) return context;
    const body = await bodyAs<ExamScheduleInput>(info.request, shapes.schedule);
    if (body instanceof Response) return body;
    const data = context.read();
    const row = visibleExam(data, context.session, info.params as Record<string, string>);
    if (!row) return missing();
    return (
      sessionProblems(data, body) ??
      HttpResponse.json({ conflicts: scheduleConflicts(data, row, body.sessions) })
    );
  }),

  command<ExamNoteCommand, ExamRow>({
    path: '/examinations/exams/:examId/schedule/publication',
    permission: 'exams.publish',
    shape: shapes.note,
    find: visibleExam,
    refusal: (work) => {
      const no = allowed('exams.publish')(work);
      if (no) return no;
      const { data, row, body } = work;
      const last = publishedSchedule(row);
      if (row.sessions.length === 0) return { fields: { schedule: 'empty' } };
      if (last && JSON.stringify(last.sessions) === JSON.stringify(row.sessions)) {
        return { fields: { schedule: 'no_changes' } };
      }
      const blocking = scheduleConflicts(data, row, row.sessions).some(
        (item) => item.severity === 'blocking',
      );
      if (blocking) return { fields: { schedule: 'has_conflicts' } };
      return last && !body.note.trim() ? reasonNeeded() : null;
    },
    versionOf: (row) => row.version,
    run: ({ data, session, row, body }) => {
      const first = row.schedules.length === 0;
      const now = row.schedules.length + 1;
      addExamEvent(
        data,
        session,
        row.events,
        first ? 'schedule_published' : 'schedule_changed',
        body.note.trim(),
      );
      row.schedules.push({
        version: now,
        publishedAt: row.events.at(-1)!.at,
        byId: session.user.id,
        reason: body.note.trim(),
        sessions: structuredClone(row.sessions),
      });
      row.version += 1;
      openRegisters(data, row);
      audit(data, session, {
        action: 'published',
        resource: 'exam_schedule',
        resourceId: row.id,
        resourceName: row.config.name,
        changes: [{ field: 'version', before: null, after: plain(String(now)) }],
        reason: body.note,
      });
      const told = new Set([
        ...registersOf(data, row.id).flatMap((item) => (item.teacherId ? [item.teacherId] : [])),
        ...data.duties
          .filter((item) => item.examId === row.id && item.status === 'published')
          .map((item) => item.staffId),
      ]);
      tellStaff(data, row, told, first ? 'published' : 'changed');
    },
    view: detail,
  }),

  http.get(url('/examinations/schedule'), async (info) => {
    const context = await open(info, 'exams.view', scoped);
    if (context instanceof Response) return context;
    const wrong = filtersOf(info.request, {}, ['from', 'to']);
    if (wrong) return wrong;
    const params = queryOf(info.request);
    const [from, to] = [params.get('from'), params.get('to')];
    if (!from || !to) {
      return fieldsProblem({
        ...(from ? {} : { from: 'required' }),
        ...(to ? {} : { to: 'required' }),
      });
    }
    if (to < from) return fieldsProblem({ to: 'before_start' });
    const data = context.read();
    const { session } = context;
    const [examId, classId, shiftId] = ['examId', 'classId', 'shiftId'].map((key) =>
      params.get(key),
    );
    const items = data.exams
      .filter(
        (row) => !row.cancelled && (!examId || row.id === examId) && seesExam(data, session, row),
      )
      .flatMap((row) =>
        // A schedule in preparation is shown to those who prepare it, and marked as such.
        (publishedSchedule(row)?.sessions ?? (manages(session) ? row.sessions : []))
          .filter((item) => {
            const subject = subjectOf(row, item.examSubjectId);
            const places = item.sectionIds.flatMap((id) => sectionBy(data, id) ?? []);
            return (
              item.date >= from &&
              item.date <= to &&
              (!classId || subject?.classId === classId) &&
              (!shiftId || places.some((place) => place.shiftId === shiftId)) &&
              (manages(session) ||
                places.some((place) =>
                  reachesCourse(session, 'exams.view', place, subject?.subjectId),
                ))
            );
          })
          .map((item) => scheduleItem(data, row, item)),
      )
      .sort(bySessionTime);
    return HttpResponse.json(context.empty ? [] : items);
  }),
];

/** Records that do not exist, and one ID used for two sessions. The rest are conflicts. */
function sessionProblems(data: Dataset, { sessions }: ExamScheduleInput) {
  const fields: Record<string, string> = {};
  sessions.forEach((item, index) => {
    if (item.sectionIds.some((id) => !sectionBy(data, id))) {
      fields[`sessions.${index}.sectionIds`] = 'unknown';
    }
    if (item.roomIds.some((id) => !data.rooms.some((room) => room.id === id))) {
      fields[`sessions.${index}.roomIds`] = 'unknown';
    }
  });
  if (new Set(sessions.map((item) => item.id)).size < sessions.length) fields.sessions = 'twice';
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

const news = {
  published: { en: 'The schedule is ready', bn: 'সময়সূচি প্রকাশ হয়েছে' },
  changed: { en: 'The schedule has changed', bn: 'সময়সূচি বদলেছে' },
  cancelled: { en: 'The examination was cancelled', bn: 'পরীক্ষাটি বাতিল হয়েছে' },
};

function tellStaff(
  data: Dataset,
  row: ExamRow,
  userIds: ReadonlySet<string>,
  what: keyof typeof news,
) {
  const { name } = row.config;
  for (const userId of userIds) {
    tellAbout(
      data,
      { en: `${news[what].en}: ${name.en}`, bn: `${news[what].bn}: ${name.bn}` },
      { userId },
      'own_exams',
    );
  }
}
