import { http, HttpResponse } from 'msw';
import type {
  AdmissionCycleInput,
  AdmissionOverview,
  ApplicationCorrection,
  ApplicationDecision,
  ApplicationReview,
  ApplicationStatus,
  AssessmentInput,
  AssessmentResult,
  CycleStatus,
  DocumentCheck,
  DocumentKind,
  EnrollmentInput,
  EnrollmentOptions,
  EnrollmentRulesUpdate,
  Permission,
  RollScope,
  StatusChange,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { isCalendarDay } from '@/shared/calendar-day';
import { latinDigits } from '@/shared/digits';
import { clock, today } from '../clock';
import {
  applicationSummary,
  applicationView,
  blocksOf,
  checkable,
  cycleOf,
  cycleView,
  mayCheckDocuments,
  mayDecide,
  reopenable,
  seesApplication,
} from '../data/applications';
import { audit, changesBetween } from '../data/audit';
import { createStudent, openEnrollment, requestLink } from '../data/lifecycle';
import { yearClosed } from '../data/links';
import { plain } from '../data/names';
import {
  campusRef,
  classRef,
  documentsOf,
  groupRef,
  placeOfApplication,
  reachesPlace,
  registrationView,
  seated,
  sectionOf,
  shiftRef,
  yearRef,
} from '../data/students';
import type { ApplicationRow, CycleRow, Dataset, PlaceFacts } from '../data/types';
import {
  fieldsProblem,
  missing,
  nextId,
  open,
  outOfScope,
  paginate,
  problem,
  queryOf,
  reasonNeeded,
  reasonOf,
  reasonProblem,
  stale,
  url,
  type Context,
} from '../http';
import {
  admissionState,
  applicationMoves,
  choicesOf,
  cleanApplicant,
  cleanCycle,
  cycleMoves,
  cycleProblems,
  sameApplication,
  seatsOf,
  sectionsFor,
  studentProblems,
} from '../rules/admissions';
import { sharesRolls, type Fields } from '../rules/academics';
import {
  cleanId,
  idProblem,
  knownStudent,
  nextRoll,
  placeProblems,
  sessionsFor,
  suggestedId,
} from '../rules/enrollment';
import { without } from '../without';
import { bodyOf, lateBodyOf } from '../rules/shape';
import { shapes } from '../rules/record-shapes';

type Info = Parameters<typeof open>[0] & {
  params: Record<string, string | readonly string[] | undefined>;
};

const wrongStep = () => problem(409, 'conflict', 'The application is not at this step');
const forbidden = (permission: Permission) => problem(403, 'forbidden', `Requires ${permission}`);

const sees = ({ session }: Context, permission: Permission, place: PlaceFacts) =>
  reachesPlace(session, permission, place);

/** The admission a list or an overview is about when nobody chose a year: the newest shown one. */
const currentYear = (data: Dataset) =>
  data.cycles
    .filter((row) => row.status !== 'draft')
    .sort((a, b) => b.opensOn.localeCompare(a.opensOn))[0]?.yearId;

function overviewOf(data: Dataset, context: Context, yearId: string | undefined) {
  const { session } = context;
  const cycles = data.cycles.filter((row) => row.yearId === yearId && row.status !== 'draft');
  const rows = data.applications.filter(
    (row) => cycleOf(data, row).yearId === yearId && seesApplication(data, session, row),
  );
  const count = (...statuses: ApplicationStatus[]) =>
    rows.filter((row) => statuses.includes(row.status)).length;
  // Two admissions of one year can lead to the same seats. They are counted once.
  const seats = new Map(
    cycles.flatMap((cycle) =>
      choicesOf(data, cycle)
        .filter((choice) => sees(context, 'admissions.view', { ...choice, yearId: cycle.yearId }))
        .map((choice) => [JSON.stringify(choice), seatsOf(data, cycle, choice)] as const),
    ),
  );
  const classes = data.classes
    .map((level) => {
      const own = [...seats.values()].filter((seat) => seat.classId === level.id);
      const sent = rows.filter((row) => row.classId === level.id);
      const sum = (key: 'capacity' | 'available' | 'enrolled') =>
        own.reduce((total, seat) => total + seat[key], 0);
      return {
        class: classRef(data, level.id),
        applications: sent.length,
        accepted: sent.filter((row) => row.status === 'accepted').length,
        enrolled: sum('enrolled'),
        capacity: sum('capacity'),
        available: sum('available'),
        shown: own.length > 0 || sent.length > 0,
      };
    })
    .filter((row) => row.shown)
    .map(({ shown: _, ...rest }) => rest);
  return {
    year: yearId ? yearRef(data, yearId) : null,
    total: rows.length,
    submitted: count('submitted'),
    underReview: count('under_review'),
    incomplete: count('needs_information'),
    assessmentPending: count('assessment_pending'),
    accepted: count('accepted', 'enrolled'),
    waitlisted: count('waitlisted'),
    rejected: count('rejected'),
    enrolled: count('enrolled'),
    enrollmentPending: count('accepted'),
    availableSeats: classes.reduce((total, row) => total + row.available, 0),
    classes,
  } satisfies AdmissionOverview;
}

/** Another published admission already takes this class for the same year. */
const offeredElsewhere = (data: Dataset, cycle: CycleRow) =>
  data.cycles.some(
    (row) =>
      row.id !== cycle.id &&
      row.yearId === cycle.yearId &&
      ['published', 'paused'].includes(row.status) &&
      admissionState(row) !== 'closed' &&
      row.offers.some((offer) => cycle.offers.some((own) => own.classId === offer.classId)),
  );

/** What a family could not use yet. An admission is only published once it leads somewhere. */
function publishProblems(data: Dataset, cycle: CycleRow): Fields {
  const fields = cycleProblems(data, without(cycle, 'id', 'version', 'status'), cycle);
  if (choicesOf(data, cycle).length === 0) fields.offers ??= 'no_sections';
  else if (offeredElsewhere(data, cycle)) fields.offers ??= 'offered_elsewhere';
  if (cycle.closesOn < today()) fields.closesOn ??= 'past';
  return fields;
}

const cycleHandlers = [
  http.get(url('/admissions/overview'), async (info) => {
    const context = await open(info, 'admissions.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const asked = queryOf(info.request).get('yearId') || currentYear(data);
    if (asked && !data.years.some((row) => row.id === asked)) return missing();
    if (!context.empty) return HttpResponse.json(overviewOf(data, context, asked));
    return HttpResponse.json(overviewOf({ ...data, applications: [], cycles: [] }, context, asked));
  }),

  http.get(url('/admissions/cycles'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const { session } = context;
    if (!can(session, 'admissions.view') && !can(session, 'admissions.configure')) {
      return forbidden('admissions.view');
    }
    const data = context.read();
    const params = queryOf(info.request);
    const items = data.cycles
      .filter(
        (row) =>
          (!params.get('status') || row.status === params.get('status')) &&
          (!params.get('yearId') || row.yearId === params.get('yearId')),
      )
      .sort((a, b) => b.opensOn.localeCompare(a.opensOn));
    const page = paginate(context.empty ? [] : items, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => cycleView(data, session, row)),
    });
  }),

  http.post(url('/admissions/cycles'), async (info) => {
    const context = await open(info, 'admissions.configure');
    if (context instanceof Response) return context;
    const input = cleanCycle(await bodyOf<AdmissionCycleInput>(info.request, shapes.cycle));
    return context.change((data) => {
      const fields = cycleProblems(data, input, null);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const cycle: CycleRow = { id: nextId(data, 'cyc'), version: 1, status: 'draft', ...input };
      data.cycles.push(cycle);
      audit(data, context.session, {
        action: 'created',
        resource: 'admission_cycle',
        resourceId: cycle.id,
        resourceName: cycle.name,
        changes: changesBetween(data, {}, summaryOf(input)),
      });
      return HttpResponse.json(cycleView(data, context.session, cycle), { status: 201 });
    });
  }),

  http.get(url('/admissions/cycles/:cycleId'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const { session } = context;
    if (!can(session, 'admissions.view') && !can(session, 'admissions.configure')) {
      return forbidden('admissions.view');
    }
    const data = context.read();
    const cycle = data.cycles.find((row) => row.id === info.params.cycleId);
    return cycle ? HttpResponse.json(cycleView(data, session, cycle)) : missing();
  }),

  http.put(url('/admissions/cycles/:cycleId'), async (info) => {
    const context = await open(info, 'admissions.configure');
    if (context instanceof Response) return context;
    const body = await bodyOf<AdmissionCycleInput & { version: number }>(
      info.request,
      shapes.cycleUpdate,
    );
    const input = cleanCycle(body);
    return context.change((data) => {
      const cycle = data.cycles.find((row) => row.id === info.params.cycleId);
      if (!cycle) return missing();
      if (cycle.version !== body.version) return stale();
      if (yearClosed(data, cycle.yearId)) {
        return problem(409, 'record_locked', 'The year of this admission is finished');
      }
      const next: CycleRow = { ...cycle, ...input };
      const fields = cycleProblems(data, input, cycle);
      if (cycle.status === 'published' || cycle.status === 'paused') {
        if (choicesOf(data, next).length === 0) fields.offers ??= 'no_sections';
        else if (offeredElsewhere(data, next)) fields.offers ??= 'offered_elsewhere';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const changes = changesBetween(data, summaryOf(cycle), summaryOf(input));
      if (changes.length > 0) {
        Object.assign(cycle, input);
        cycle.version += 1;
        audit(data, context.session, {
          action: 'updated',
          resource: 'admission_cycle',
          resourceId: cycle.id,
          resourceName: cycle.name,
          changes,
        });
      }
      return HttpResponse.json(cycleView(data, context.session, cycle));
    });
  }),

  http.post(url('/admissions/cycles/:cycleId/status'), async (info) => {
    const context = await open(info, 'admissions.configure');
    if (context instanceof Response) return context;
    const body = await bodyOf<StatusChange>(info.request, shapes.status);
    const status = body.status as CycleStatus;
    return context.change((data) => {
      const cycle = data.cycles.find((row) => row.id === info.params.cycleId);
      if (!cycle) return missing();
      if (cycle.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      if (!cycleMoves[cycle.status].includes(status)) {
        return problem(409, 'conflict', `Cannot go from ${cycle.status} to ${status}`);
      }
      if (status === 'published') {
        const fields = publishProblems(data, cycle);
        if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      }
      const reason = reasonOf(body.reason);
      // The first publication explains itself. Everything after it changes what families were told.
      if (cycle.status !== 'draft' && !reason) return reasonNeeded();
      const before = cycle.status;
      cycle.status = status;
      cycle.version += 1;
      audit(data, context.session, {
        action: status === 'published' && before === 'draft' ? 'published' : 'status_changed',
        resource: 'admission_cycle',
        resourceId: cycle.id,
        resourceName: cycle.name,
        changes: [{ field: 'status', before: plain(before), after: plain(status) }],
        reason,
      });
      return HttpResponse.json(cycleView(data, context.session, cycle));
    });
  }),
];

/** Settings in a form the history can show: chosen classes and lists instead of nested records. */
function summaryOf({
  offers,
  fields,
  documents,
  ...rest
}: AdmissionCycleInput & { id?: string; status?: string; version?: number }) {
  return {
    ...without(rest, 'id', 'status', 'version'),
    classIds: offers.map((offer) => offer.classId),
    offers: offers.map(({ classId, groupIds, shiftIds, campusIds, sectionIds }) => [
      classId,
      ...groupIds,
      ...shiftIds,
      ...campusIds,
      ...sectionIds,
    ]),
    requiredFields: fields.filter((item) => item.rule === 'required').map((item) => item.field),
    optionalFields: fields.filter((item) => item.rule === 'optional').map((item) => item.field),
    requiredDocuments: documents.filter((item) => item.required).map((item) => item.kind),
    optionalDocuments: documents.filter((item) => !item.required).map((item) => item.kind),
  };
}

/**
 * Finds the application of a request. Someone who may not see it gets the same
 * answer as for one that does not exist; someone who may see it but not do this
 * is told so.
 */
function reach(data: Dataset, context: Context, info: Info, permission: Permission) {
  const row = data.applications.find((item) => item.id === info.params.applicationId);
  if (!row || !seesApplication(data, context.session, row)) return missing();
  return sees(context, permission, placeOfApplication(data, row)) ? row : outOfScope();
}

function step(
  data: Dataset,
  { session }: Context,
  row: ApplicationRow,
  to: ApplicationStatus,
  { reason, exceptional = false }: { reason?: string; exceptional?: boolean } = {},
) {
  row.events.push({
    id: nextId(data, 'ape'),
    at: clock.now,
    actorId: session.user.id,
    from: row.status,
    to,
    ...(reason ? { reason } : {}),
    exceptional,
  });
  row.status = to;
  row.version += 1;
}

const answer = (data: Dataset, { session }: Context, row: ApplicationRow, status = 200) =>
  HttpResponse.json(applicationView(data, session, row), { status });

const nameOrder = (a: ApplicationRow, b: ApplicationRow) =>
  a.student.name.en.localeCompare(b.student.name.en);

const applicationHandlers = [
  http.get(url('/admissions/applications'), async (info) => {
    const context = await open(info, 'admissions.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const q = latinDigits(params.get('q')?.trim().toLowerCase() ?? '');
    const same = (key: string, value: string) => !params.get(key) || params.get(key) === value;
    const items = data.applications
      .filter((row) => {
        const day = row.submittedAt.slice(0, 10);
        return (
          seesApplication(data, context.session, row) &&
          same('status', row.status) &&
          same('yearId', cycleOf(data, row).yearId) &&
          same('classId', row.classId) &&
          same('shiftId', row.shiftId) &&
          same('campusId', row.campusId) &&
          (!params.get('from') || day >= params.get('from')!) &&
          (!params.get('to') || day <= params.get('to')!) &&
          (!q ||
            `${row.student.name.en} ${row.student.name.bn} ${row.reference}`
              .toLowerCase()
              .includes(q))
        );
      })
      .sort((a, b) => {
        if (params.get('sort') === 'name') return nameOrder(a, b);
        const order = a.submittedAt.localeCompare(b.submittedAt) || a.id.localeCompare(b.id);
        return params.get('sort') === 'oldest' ? order : -order;
      });
    const page = paginate(context.empty ? [] : items, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => applicationSummary(data, context.session, row)),
    });
  }),

  http.get(url('/admissions/applications/:applicationId'), async (info) => {
    const context = await open(info, 'admissions.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const row = reach(data, context, info, 'admissions.view');
    return row instanceof Response ? row : answer(data, context, row);
  }),

  http.put(url('/admissions/applications/:applicationId'), async (info) => {
    const context = await open(info, 'admissions.review', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<ApplicationCorrection>(info.request, shapes.correction);
    return context.change((data) => {
      const row = reach(data, context, info, 'admissions.review');
      if (row instanceof Response) return row;
      if (row.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      if (['submitted', 'rejected', 'enrolled'].includes(row.status)) return wrongStep();
      const cycle = cycleOf(data, row);
      const student = cleanApplicant(body.student);
      const fields = studentProblems(cycle, student);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (sameApplication(data, cycle.id, row.classId, student, row.id)) {
        return fieldsProblem({ application: 'duplicate' });
      }
      const blank = Object.fromEntries(Object.keys(row.student).map((key) => [key, null]));
      const changes = changesBetween(data, row.student, { ...blank, ...student });
      if (changes.length === 0) return answer(data, context, row);
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      audit(data, context.session, {
        action: 'updated',
        resource: 'application',
        resourceId: row.id,
        resourceName: student.name,
        changes,
        reason,
      });
      row.student = student;
      row.version += 1;
      return answer(data, context, row);
    });
  }),

  http.post(url('/admissions/applications/:applicationId/review'), async (info) => {
    const context = await open(info, 'admissions.review', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<ApplicationReview>(info.request, shapes.review);
    return context.change((data) => {
      const row = reach(data, context, info, 'admissions.review');
      if (row instanceof Response) return row;
      if (row.version !== body.version) return stale();
      const unfit = reasonProblem(body.message, 'message');
      if (unfit) return unfit;
      const steps = {
        start: ['submitted', 'under_review'],
        ask: ['under_review', 'needs_information'],
        resume: ['needs_information', 'under_review'],
      } as const;
      const move = steps[body.step] as (typeof steps)[keyof typeof steps] | undefined;
      if (move?.[0] !== row.status) return wrongStep();
      const message = reasonOf(body.message);
      if (body.step !== 'start' && !message) return fieldsProblem({ message: 'required' });
      const known = cycleOf(data, row).documents.map((item) => item.kind);
      const documents = (Array.isArray(body.documents) ? body.documents : []).filter(
        (kind, index, all) => all.indexOf(kind) === index,
      ) as DocumentKind[];
      if (documents.some((kind) => !known.includes(kind))) {
        return fieldsProblem({ documents: 'unknown_value' });
      }
      const before = row.status;
      step(data, context, row, move[1], { reason: message });
      row.request = body.step === 'ask' ? { message, documents } : null;
      if (body.step === 'ask') row.answer = null;
      audit(data, context.session, {
        action: 'status_changed',
        resource: 'application',
        resourceId: row.id,
        resourceName: row.student.name,
        changes: [{ field: 'status', before: plain(before), after: plain(row.status) }],
        reason: message,
      });
      return answer(data, context, row);
    });
  }),

  http.post(url('/admissions/applications/:applicationId/documents/:documentId'), async (info) => {
    const context = await open(info, 'admissions.review', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<DocumentCheck>(info.request, shapes.documentCheck);
    return context.change((data) => {
      const row = reach(data, context, info, 'admissions.review');
      if (row instanceof Response) return row;
      if (!mayCheckDocuments(data, context.session, row)) {
        return forbidden('student_documents.view');
      }
      const file = documentsOf(data, { applicationId: row.id }).find(
        (item) => item.id === info.params.documentId,
      );
      if (!file) return missing();
      if (row.version !== body.version) return stale();
      const unfit = reasonProblem(body.note, 'note');
      if (unfit) return unfit;
      if (!checkable.includes(row.status)) return wrongStep();
      if (body.status !== 'verified' && body.status !== 'rejected') {
        return fieldsProblem({ status: 'unknown_value' });
      }
      const note = reasonOf(body.note);
      if (body.status === 'rejected' && !note) return fieldsProblem({ note: 'required' });
      const before = file.status;
      file.status = body.status;
      file.checkedById = context.session.user.id;
      file.checkedAt = clock.now;
      if (note) file.note = note;
      else delete file.note;
      row.version += 1;
      audit(data, context.session, {
        action: body.status,
        resource: 'student_document',
        resourceId: file.id,
        resourceName: row.student.name,
        changes: [
          { field: 'document', before: null, after: plain(file.kind) },
          { field: 'status', before: plain(before), after: plain(file.status) },
        ],
        reason: note,
      });
      return answer(data, context, row);
    });
  }),

  http.post(url('/admissions/applications/:applicationId/assessments'), async (info) => {
    const context = await open(info, 'admissions.review', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<AssessmentInput>(info.request, shapes.assessment);
    return context.change((data) => {
      const row = reach(data, context, info, 'admissions.review');
      if (row instanceof Response) return row;
      if (row.version !== body.version) return stale();
      const unfit = reasonProblem(body.note, 'note');
      if (unfit) return unfit;
      if (row.status !== 'under_review' || !cycleOf(data, row).assessment) return wrongStep();
      if (!isCalendarDay(body.heldOn)) return fieldsProblem({ heldOn: 'required' });
      if (body.heldOn < today()) return fieldsProblem({ heldOn: 'past' });
      row.assessments.push({
        id: nextId(data, 'asm'),
        heldOn: body.heldOn,
        status: 'scheduled',
        score: null,
        note: reasonOf(body.note),
        recordedById: null,
      });
      step(data, context, row, 'assessment_pending');
      audit(data, context.session, {
        action: 'status_changed',
        resource: 'application',
        resourceId: row.id,
        resourceName: row.student.name,
        changes: [
          { field: 'status', before: plain('under_review'), after: plain('assessment_pending') },
          { field: 'heldOn', before: null, after: plain(body.heldOn) },
        ],
      });
      return answer(data, context, row, 201);
    });
  }),

  http.post(
    url('/admissions/applications/:applicationId/assessments/:assessmentId'),
    async (info) => {
      const context = await open(info, 'admissions.review', { everywhere: false });
      if (context instanceof Response) return context;
      const body = await bodyOf<AssessmentResult>(info.request, shapes.assessmentResult);
      return context.change((data) => {
        const row = reach(data, context, info, 'admissions.review');
        if (row instanceof Response) return row;
        const assessment = row.assessments.find((item) => item.id === info.params.assessmentId);
        if (!assessment) return missing();
        if (row.version !== body.version) return stale();
        const unfit = reasonProblem(body.note, 'note');
        if (unfit) return unfit;
        if (row.status !== 'assessment_pending' || assessment.status !== 'scheduled') {
          return wrongStep();
        }
        const fields: Fields = {};
        if (body.status !== 'completed' && body.status !== 'absent') fields.status = 'required';
        const score = body.status === 'completed' ? (body.score ?? null) : null;
        if (score !== null && (!Number.isInteger(score) || score < 0 || score > 100)) {
          fields.score = 'score';
        }
        if (Object.keys(fields).length > 0) return fieldsProblem(fields);
        assessment.status = body.status;
        assessment.score = score;
        assessment.note = reasonOf(body.note);
        assessment.recordedById = context.session.user.id;
        step(data, context, row, 'under_review');
        audit(data, context.session, {
          action: 'updated',
          resource: 'application',
          resourceId: row.id,
          resourceName: row.student.name,
          changes: [
            { field: 'assessment', before: plain('scheduled'), after: plain(assessment.status) },
            ...(score === null
              ? []
              : [{ field: 'score', before: null, after: plain(String(score)) }]),
          ],
        });
        return answer(data, context, row);
      });
    },
  ),

  http.post(url('/admissions/applications/:applicationId/decision'), async (info) => {
    const context = await open(info, 'admissions.decide', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<ApplicationDecision>(info.request, shapes.decision);
    return context.change((data) => {
      const row = reach(data, context, info, 'admissions.decide');
      if (row instanceof Response) return row;
      if (!mayDecide(data, context.session, row)) {
        return problem(403, 'forbidden', 'This admission names other roles for the decision');
      }
      if (row.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      const { decision } = body;
      const to: ApplicationStatus = decision === 'reopened' ? 'under_review' : decision;
      const fits =
        decision === 'reopened'
          ? reopenable.includes(row.status)
          : ['accepted', 'waitlisted', 'rejected'].includes(decision) &&
            applicationMoves[row.status].includes(to);
      if (!fits) return wrongStep();
      if (decision === 'waitlisted' && !cycleOf(data, row).waitlist) {
        return problem(409, 'conflict', 'This admission has no waiting list', {
          decision: 'no_waitlist',
        });
      }
      const reason = reasonOf(body.reason);
      const blocks = decision === 'accepted' ? blocksOf(data, row) : [];
      if (blocks.length > 0 && body.exceptional !== true) {
        return problem(
          409,
          'conflict',
          'Something is unfinished',
          Object.fromEntries(blocks.map((block) => [block, block])),
        );
      }
      const exceptional = blocks.length > 0 || decision === 'reopened';
      if (!reason && (exceptional || decision === 'rejected')) return reasonNeeded();
      const before = row.status;
      step(data, context, row, to, { reason, exceptional });
      audit(data, context.session, {
        action: 'decided',
        resource: 'application',
        resourceId: row.id,
        resourceName: row.student.name,
        changes: [
          { field: 'status', before: plain(before), after: plain(to) },
          ...(blocks.length > 0
            ? [{ field: 'exceptions', before: null, after: plain(blocks.join('; ')) }]
            : []),
        ],
        reason,
      });
      return answer(data, context, row);
    });
  }),
];

const placeView = (data: Dataset, section: Dataset['sections'][number]) => {
  const enrolled = seated(data, section.id).length;
  return {
    section: { id: section.id, name: section.name },
    shift: shiftRef(data, section.shiftId),
    campus: campusRef(data, section.campusId),
    group: groupRef(data, section.groupId),
    capacity: section.capacity,
    enrolled,
    available: Math.max(0, section.capacity - enrolled),
    nextRoll: nextRoll(data, section.id),
  };
};

const rollScopes: readonly RollScope[] = ['section', 'class_shift', 'class'];

const enrollmentHandlers = [
  http.get(url('/admissions/applications/:applicationId/enrollment'), async (info) => {
    const context = await open(info, 'enrollments.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const row = reach(data, context, info, 'enrollments.manage');
    if (row instanceof Response) return row;
    if (row.status !== 'accepted') return wrongStep();
    const cycle = cycleOf(data, row);
    return HttpResponse.json({
      year: yearRef(data, cycle.yearId),
      class: classRef(data, row.classId),
      sessions: sessionsFor(data, cycle.yearId, row.classId).map(({ id, name }) => ({ id, name })),
      sections: sectionsFor(data, cycle, row).map((section) => placeView(data, section)),
      suggestedId: suggestedId(data),
      rollScope: data.enrollmentRules.rollScope,
    } satisfies EnrollmentOptions);
  }),

  /**
   * Makes the applicant a student. The identity, the account and its role, the
   * student record, the enrollment and the guardian requests are saved together
   * with the application, or nothing is.
   */
  http.post(url('/admissions/applications/:applicationId/enrollment'), async (info) => {
    const context = await open(info, 'enrollments.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const { body, wrong } = await lateBodyOf<EnrollmentInput>(info.request, shapes.enrollment);
    return context.change((data) => {
      const row = reach(data, context, info, 'enrollments.manage');
      if (row instanceof Response) return row;
      if (row.studentId || row.status === 'enrolled') {
        return problem(409, 'conflict', 'Already enrolled', { application: 'already_enrolled' });
      }
      if (row.version !== body.version) return stale();
      if (row.status !== 'accepted') return wrongStep();
      if (wrong) return wrong;
      const cycle = cycleOf(data, row);
      const place = {
        sectionId: String(body.sectionId ?? ''),
        sessionId: body.sessionId || null,
        roll: body.roll,
      };
      const fields = placeProblems(data, place);
      const offered = sectionsFor(data, cycle, row).some((item) => item.id === place.sectionId);
      if (!offered && !fields.sectionId) fields.sectionId = 'mismatch';
      const institutionalId = cleanId(body.institutionalId);
      const wrongId = idProblem(data, institutionalId);
      if (wrongId) fields.institutionalId = wrongId;
      if (body.start !== 'active' && body.start !== 'invited') fields.start = 'required';
      const { name, ...personal } = row.student;
      if (knownStudent(data, name, personal.dateOfBirth)) fields.application = 'known_student';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      const reason = `Admission ${row.reference}`;
      const student = createStudent(data, context.session, {
        name,
        institutionalId,
        personal,
        start: body.start,
        applicationId: row.id,
        reason,
      });
      const enrollment = openEnrollment(data, context.session, student, place, 'admission', reason);
      for (const file of documentsOf(data, { applicationId: row.id })) file.studentId = student.id;
      for (const guardian of row.guardians) requestLink(data, context.session, student, guardian);
      row.studentId = student.id;
      step(data, context, row, 'enrolled');
      audit(data, context.session, {
        action: 'enrolled',
        resource: 'application',
        resourceId: row.id,
        resourceName: name,
        changes: [
          { field: 'status', before: plain('accepted'), after: plain('enrolled') },
          ...changesBetween(
            data,
            {},
            { institutionalId, yearId: sectionOf(data, place).yearId, ...place },
          ),
        ],
      });
      return HttpResponse.json(registrationView(data, student, enrollment), { status: 201 });
    });
  }),

  http.get(url('/enrollment-rules'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const { session } = context;
    if (!can(session, 'admissions.configure') && !can(session, 'enrollments.manage')) {
      return forbidden('admissions.configure');
    }
    return HttpResponse.json(context.read().enrollmentRules);
  }),

  http.put(url('/enrollment-rules'), async (info) => {
    const context = await open(info, 'admissions.configure');
    if (context instanceof Response) return context;
    const body = await bodyOf<EnrollmentRulesUpdate>(info.request, shapes.enrollmentRules);
    return context.change((data) => {
      const rules = data.enrollmentRules;
      if (rules.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      const next = { rollScope: body.rollScope, idPrefix: cleanId(body.idPrefix) };
      const fields: Fields = {};
      if (!rollScopes.includes(next.rollScope)) fields.rollScope = 'required';
      else if (rollsClash(data, next.rollScope)) fields.rollScope = 'rolls_clash';
      if (!/^[A-Z]{2,5}-$/.test(next.idPrefix)) fields.idPrefix = 'id_prefix';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const changes = changesBetween(data, rules, next);
      if (changes.length === 0) return HttpResponse.json(rules);
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      Object.assign(rules, next);
      rules.version += 1;
      audit(data, context.session, {
        action: 'updated',
        resource: 'enrollment_rules',
        resourceId: 'enrollment-rules',
        resourceName: { en: 'Enrollment rules', bn: 'নিবন্ধনের নিয়ম' },
        changes,
        reason,
      });
      return HttpResponse.json(rules);
    });
  }),
];

/** A stricter rule cannot start while two students already share a roll under it. */
const rollsClash = (data: Dataset, scope: RollScope) => {
  const rows = data.enrollments.filter((row) => !row.closedAs);
  return rows.some((a, index) =>
    rows
      .slice(index + 1)
      .some((b) => a.roll === b.roll && sharesRolls(scope, sectionOf(data, a), sectionOf(data, b))),
  );
};

export const admissionHandlers = [...cycleHandlers, ...applicationHandlers, ...enrollmentHandlers];
