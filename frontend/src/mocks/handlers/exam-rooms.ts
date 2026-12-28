import { http, HttpResponse } from 'msw';
import type {
  AdmitCardEntry,
  AdmitCardIssue,
  AdmitCardList,
  AdmitCardReissue,
  DutyInput,
  DutyPublication,
  DutyReplacement,
  DutyStaff,
  ExamNoteCommand,
  ExamReasonCommand,
  ExamSessionInput,
  Permission,
  SeatingInput,
  SeatingRequest,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { clock } from '../clock';
import { audit } from '../data/audit';
import type { Refusal } from '../data/discipline';
import {
  candidates,
  cardBlock,
  cardEntry,
  clearanceOf,
  dutyBoard,
  dutyProblem,
  isActiveDuty,
  isRunning,
  seatingProblems,
  seatingView,
  suggestSeats,
} from '../data/exam-rooms';
import type { DutyRow, ExamRow, SeatingRow } from '../data/exam-types';
import {
  addExamEvent,
  bySessionTime,
  examBy,
  examSummary,
  publishedSchedule,
  scheduleItem,
  seesExam,
  sessionOfExam,
  tellAbout,
} from '../data/examinations';
import { plain } from '../data/names';
import { personRef } from '../data/schedule';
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
import type { Fields } from '../rules/academics';
import { examShapes as shapes } from '../rules/exam-shapes';
import { bodyAs } from '../rules/shape';
import { command, conflict, refused } from './exam-commands';

const findExam = (data: Dataset, session: Session, { examId }: Record<string, string>) => {
  const row = examBy(data, examId!);
  return row && seesExam(data, session, row) ? row : undefined;
};

/** Rooms, duties and cards all need the right for the whole school and a running examination. */
function blocked(
  data: Dataset,
  session: Session,
  exam: ExamRow,
  permission: Permission,
): Refusal | null {
  if (!canEverywhere(session, permission)) return { scope: true };
  if (exam.cancelled) return { fields: { exam: 'cancelled' } };
  if (!isRunning(data, exam)) return { locked: true, fields: { exam: 'year_closed' } };
  return null;
}

/* ---------------------------------------------------------------- Seating */

interface Place {
  exam: ExamRow;
  item: ExamSessionInput;
}

function findPlace(
  data: Dataset,
  session: Session,
  params: Record<string, string>,
): Place | undefined {
  const exam = findExam(data, session, params);
  // Only sessions other people can rely on get a seating plan.
  const item = exam && sessionOfExam(exam, params.sessionId!);
  return exam && item && { exam, item };
}

const planOf = (data: Dataset, { exam, item }: Place) =>
  data.seating.find((row) => row.examId === exam.id && row.sessionId === item.id);

function unknownSeats(data: Dataset, { rooms, seats }: Pick<SeatingInput, 'rooms' | 'seats'>) {
  const fields: Fields = {};
  rooms.forEach(({ roomId }, index) => {
    if (!data.rooms.some((room) => room.id === roomId)) {
      fields[`rooms.${index}.roomId`] = 'unknown';
    }
  });
  const students = new Set(data.students.map((row) => row.id));
  seats.forEach(({ studentId }, index) => {
    if (!students.has(studentId)) fields[`seats.${index}.studentId`] = 'unknown';
  });
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

const seatingAudit = (
  data: Dataset,
  session: Session,
  { exam }: Place,
  row: SeatingRow,
  action: 'updated' | 'published',
  reason = '',
) =>
  audit(data, session, {
    action,
    resource: 'seating_plan',
    resourceId: row.id,
    resourceName: exam.config.name,
    reason,
  });

/* ----------------------------------------------------------------- Duties */

const dutyNews = {
  published: { en: 'New invigilation duty', bn: 'পরীক্ষার নতুন দায়িত্ব' },
  replaced: { en: 'Your invigilation duty went to someone else', bn: 'আপনার দায়িত্ব অন্যজন পেয়েছেন' },
  cancelled: { en: 'An invigilation duty was cancelled', bn: 'পরীক্ষার একটি দায়িত্ব বাতিল হয়েছে' },
};

function tellInvigilator(
  data: Dataset,
  exam: ExamRow,
  userId: string,
  what: keyof typeof dutyNews,
) {
  const { name } = exam.config;
  tellAbout(
    data,
    { en: `${dutyNews[what].en}: ${name.en}`, bn: `${dutyNews[what].bn}: ${name.bn}` },
    { userId },
    'own_exams',
  );
}

const dutyAudit = (
  data: Dataset,
  session: Session,
  exam: ExamRow,
  row: DutyRow,
  action: Parameters<typeof audit>[2]['action'],
  reason = '',
) =>
  audit(data, session, {
    action,
    resource: 'invigilation',
    resourceId: row.id,
    resourceName: exam.config.name,
    changes: [
      {
        field: 'teacherId',
        before: null,
        after: {
          en: personRef(data, row.staffId).name.en,
          bn: personRef(data, row.staffId).name.bn,
        },
      },
    ],
    reason,
  });

const newDuty = (
  data: Dataset,
  exam: ExamRow,
  facts: Pick<DutyRow, 'sessionId' | 'roomId' | 'staffId' | 'status'>,
): DutyRow => {
  const row = { id: nextId(data, 'dty'), version: 1, examId: exam.id, ...facts, events: [] };
  data.duties.push(row);
  return row;
};

interface Held {
  exam: ExamRow;
  duty: DutyRow;
}

const findDuty = (
  data: Dataset,
  session: Session,
  params: Record<string, string>,
): Held | undefined => {
  const exam = findExam(data, session, params);
  const duty =
    exam && data.duties.find((row) => row.id === params.dutyId && row.examId === exam.id);
  return exam && duty && { exam, duty };
};

const dutyRefusal = (data: Dataset, session: Session, { exam, duty }: Held) =>
  blocked(data, session, exam, 'invigilation.manage') ??
  (isActiveDuty(duty) ? null : { fields: { duty: 'not_active' } });

/* ------------------------------------------------------------ Admit cards */

const states = ['waiting', 'issued', 'review', 'restricted', 'outdated'] as const;

function inState(entry: AdmitCardEntry, state: string | null) {
  if (state === 'waiting') return entry.card === null && entry.blocked === null;
  if (state === 'issued') return entry.card !== null;
  if (state === 'review') {
    return entry.clearance === 'review_required' || entry.clearance === 'decision_pending';
  }
  if (state === 'restricted') return entry.clearance === 'restricted';
  return state === 'outdated' ? entry.outdated : true;
}

function cardList(
  data: Dataset,
  session: Session,
  exam: ExamRow,
  request: Request,
  empty = false,
): AdmitCardList {
  const params = queryOf(request);
  const everybody = empty
    ? []
    : candidates(data, exam).map((student) => cardEntry(data, exam, student));
  const count = (state: string) => everybody.filter((entry) => inState(entry, state)).length;
  const search = params.get('search')?.trim().toLowerCase() ?? '';
  const sectionId = params.get('sectionId');
  const shown = everybody.filter(
    (entry) =>
      inState(entry, params.get('state')) &&
      (!sectionId || entry.section.id === sectionId) &&
      [
        entry.student.name.en,
        entry.student.name.bn,
        entry.student.institutionalId,
        entry.card?.number ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(search),
  );
  return {
    exam: examSummary(data, session, exam),
    counts: {
      students: everybody.length,
      issued: count('issued'),
      waiting: count('waiting'),
      review: count('review'),
      restricted: count('restricted'),
      outdated: count('outdated'),
    },
    sessions: [...(publishedSchedule(exam)?.sessions ?? [])]
      .sort(bySessionTime)
      .map((item) => scheduleItem(data, exam, item)),
    ...paginate(shown, request),
    mayIssue: blocked(data, session, exam, 'admit_cards.manage') === null,
  };
}

/** Every issue is a line of its own. A card that was printed before stays in the history. */
function issueCard(
  data: Dataset,
  session: Session,
  exam: ExamRow,
  studentId: string,
  reason: string,
) {
  const earlier = data.admitCards.filter(
    (row) => row.examId === exam.id && row.studentId === studentId,
  );
  const issue = earlier.length + 1;
  const number =
    earlier[0]?.number ??
    `${exam.reference}-${String(
      new Set(data.admitCards.filter((row) => row.examId === exam.id).map((row) => row.studentId))
        .size + 1,
    ).padStart(4, '0')}`;
  const id = nextId(data, 'adm');
  data.admitCards.push({
    id,
    number,
    issue,
    examId: exam.id,
    studentId,
    issuedAt: clock.now,
    byId: session.user.id,
    reason,
    scheduleVersion: publishedSchedule(exam)!.version,
    clearance: clearanceOf(data, studentId),
  });
  audit(data, session, {
    action: 'published',
    resource: 'admit_card',
    resourceId: id,
    resourceName: plain(number),
    reason,
  });
}

export const examRoomHandlers = [
  http.get(url('/examinations/exams/:examId/sessions/:sessionId/seating'), async (info) => {
    const context = await open(info, 'seating.manage');
    if (context instanceof Response) return context;
    const data = context.read();
    const place = findPlace(data, context.session, info.params as Record<string, string>);
    return place
      ? HttpResponse.json(seatingView(data, context.session, place.exam, place.item))
      : missing();
  }),

  command<SeatingInput, Place>({
    method: 'put',
    path: '/examinations/exams/:examId/sessions/:sessionId/seating',
    permission: 'seating.manage',
    shape: shapes.seating,
    find: findPlace,
    refusal: ({ data, session, row }) => blocked(data, session, row.exam, 'seating.manage'),
    versionOf: (place, { data }) => planOf(data, place)?.version ?? 0,
    run: ({ data, session, row: place, body }) => {
      const wrong = unknownSeats(data, body);
      if (wrong) return wrong;
      let row = planOf(data, place);
      if (!row) {
        row = {
          id: nextId(data, 'sea'),
          version: 0,
          examId: place.exam.id,
          sessionId: place.item.id,
          rooms: [],
          seats: [],
          published: [],
        };
        data.seating.push(row);
      }
      row.rooms = body.rooms;
      row.seats = body.seats;
      row.version += 1;
      seatingAudit(data, session, place, row, 'updated');
    },
    view: ({ data, session, row }) => seatingView(data, session, row.exam, row.item),
  }),

  http.post(
    url('/examinations/exams/:examId/sessions/:sessionId/seating/suggestion'),
    async (info) => {
      const context = await open(info, 'seating.manage');
      if (context instanceof Response) return context;
      const body = await bodyAs<SeatingRequest>(info.request, shapes.seatingRequest);
      if (body instanceof Response) return body;
      const data = context.read();
      const place = findPlace(data, context.session, info.params as Record<string, string>);
      if (!place) return missing();
      const no = blocked(data, context.session, place.exam, 'seating.manage');
      if (no) return refused(no);
      return (
        unknownSeats(data, { rooms: body.rooms, seats: [] }) ??
        HttpResponse.json(suggestSeats(data, place.item, body))
      );
    },
  ),

  command<ExamNoteCommand, Place>({
    path: '/examinations/exams/:examId/sessions/:sessionId/seating/publication',
    permission: 'seating.manage',
    shape: shapes.note,
    find: findPlace,
    refusal: ({ data, session, row: place, body }) => {
      const no = blocked(data, session, place.exam, 'seating.manage');
      if (no) return no;
      const row = planOf(data, place);
      if (!row) return { fields: { seating: 'empty' } };
      const last = row.published.at(-1);
      if (
        last &&
        JSON.stringify([last.rooms, last.seats]) === JSON.stringify([row.rooms, row.seats])
      ) {
        return { fields: { seating: 'no_changes' } };
      }
      const problem = seatingProblems(data, place.exam, place.item, row).find(
        (item) => item.severity === 'blocking',
      );
      if (problem) return { fields: { seating: problem.code } };
      return last && !body.note.trim() ? reasonNeeded() : null;
    },
    versionOf: (place, { data }) => planOf(data, place)!.version,
    run: ({ data, session, row: place, body }) => {
      const row = planOf(data, place)!;
      row.published.push({
        version: row.published.length + 1,
        publishedAt: clock.now,
        byId: session.user.id,
        reason: body.note.trim(),
        rooms: structuredClone(row.rooms),
        seats: structuredClone(row.seats),
      });
      row.version += 1;
      addExamEvent(data, session, place.exam.events, 'seating_published', body.note.trim());
      seatingAudit(data, session, place, row, 'published', body.note);
    },
    view: ({ data, session, row }) => seatingView(data, session, row.exam, row.item),
  }),

  http.get(url('/examinations/exams/:examId/duties'), async (info) => {
    const context = await open(info, 'invigilation.manage');
    if (context instanceof Response) return context;
    const data = context.read();
    const exam = findExam(data, context.session, info.params as Record<string, string>);
    return exam ? HttpResponse.json(dutyBoard(data, context.session, exam)) : missing();
  }),

  http.get(url('/examinations/exams/:examId/duties/staff'), async (info) => {
    const context = await open(info, 'invigilation.manage');
    if (context instanceof Response) return context;
    const sessionId = queryOf(info.request).get('sessionId');
    if (!sessionId) return fieldsProblem({ sessionId: 'required' });
    const data = context.read();
    const exam = findExam(data, context.session, info.params as Record<string, string>);
    const item = exam && sessionOfExam(exam, sessionId);
    if (!exam || !item) return missing();
    const staff: DutyStaff[] = data.members
      .filter((member) => member.category === 'teacher')
      .map((member) => ({
        staff: personRef(data, member.userId),
        title: member.title,
        problem: dutyProblem(data, exam, {
          sessionId,
          staffId: member.userId,
          roomId: item.roomIds[0] ?? '',
        }),
        duties: data.duties.filter(
          (row) => row.examId === exam.id && row.staffId === member.userId && isActiveDuty(row),
        ).length,
      }))
      // Free colleagues first, and among them whoever has done the least so far.
      .sort(
        (a, b) =>
          Number(a.problem !== null) - Number(b.problem !== null) ||
          a.duties - b.duties ||
          a.staff.name.en.localeCompare(b.staff.name.en),
      );
    return HttpResponse.json(context.empty ? [] : staff);
  }),

  command<DutyInput, ExamRow>({
    path: '/examinations/exams/:examId/duties',
    permission: 'invigilation.manage',
    shape: shapes.duty,
    find: findExam,
    refusal: ({ data, session, row }) => blocked(data, session, row, 'invigilation.manage'),
    run: ({ data, session, row: exam, body }) => {
      const { sessionId, roomId, staffId } = body;
      const item = sessionOfExam(exam, sessionId);
      if (!item) return fieldsProblem({ sessionId: 'unknown' });
      if (!item.roomIds.includes(roomId)) return fieldsProblem({ roomId: 'unknown' });
      if (!data.members.some((row) => row.userId === staffId)) {
        return fieldsProblem({ staffId: 'unknown' });
      }
      const held = data.duties.filter(
        (row) =>
          row.examId === exam.id &&
          row.sessionId === sessionId &&
          row.roomId === roomId &&
          isActiveDuty(row),
      );
      if (held.length >= exam.config.invigilatorsPerRoom) return conflict('duty', 'room_full');
      const code = dutyProblem(data, exam, { sessionId, roomId, staffId });
      if (code) return conflict('duty', code);
      const row = newDuty(data, exam, { sessionId, roomId, staffId, status: 'draft' });
      addExamEvent(data, session, row.events, 'duty_assigned');
      dutyAudit(data, session, exam, row, 'assigned');
    },
    view: ({ data, session, row }) => dutyBoard(data, session, row),
  }),

  command<DutyPublication, ExamRow>({
    path: '/examinations/exams/:examId/duties/publication',
    permission: 'invigilation.manage',
    shape: shapes.dutyPublication,
    find: findExam,
    refusal: ({ data, session, row }) => blocked(data, session, row, 'invigilation.manage'),
    run: ({ data, session, row: exam, body }) => {
      const rows: DutyRow[] = [];
      for (const { id, version } of body.duties) {
        const row = data.duties.find((item) => item.id === id && item.examId === exam.id);
        if (!row) return missing();
        if (row.version !== version) return stale();
        if (row.status !== 'draft' || rows.includes(row)) return conflict('duty', 'not_draft');
        rows.push(row);
      }
      // Much can have changed since the draft, so every duty is checked once more.
      for (const row of rows) {
        const code = dutyProblem(data, exam, row);
        if (code) return conflict('duty', code);
      }
      for (const row of rows) {
        row.status = 'published';
        row.version += 1;
        addExamEvent(data, session, row.events, 'duty_published');
        dutyAudit(data, session, exam, row, 'published');
        tellInvigilator(data, exam, row.staffId, 'published');
      }
    },
    view: ({ data, session, row }) => dutyBoard(data, session, row),
  }),

  command<DutyReplacement, Held>({
    path: '/examinations/exams/:examId/duties/:dutyId/replacement',
    permission: 'invigilation.manage',
    shape: shapes.replacement,
    find: findDuty,
    refusal: ({ data, session, row }) => dutyRefusal(data, session, row),
    versionOf: ({ duty }) => duty.version,
    run: ({ data, session, row: { exam, duty }, body }) => {
      const { staffId } = body;
      if (staffId === duty.staffId) return fieldsProblem({ staffId: 'no_change' });
      if (!data.members.some((row) => row.userId === staffId)) {
        return fieldsProblem({ staffId: 'unknown' });
      }
      const { sessionId, roomId, status } = duty;
      const code = dutyProblem(data, exam, { sessionId, roomId, staffId });
      if (code) return conflict('duty', code);
      const reason = body.reason.trim();
      duty.status = 'replaced';
      duty.version += 1;
      addExamEvent(data, session, duty.events, 'duty_replaced', reason);
      const next = newDuty(data, exam, { sessionId, roomId, staffId, status });
      addExamEvent(data, session, next.events, 'duty_assigned', reason);
      dutyAudit(data, session, exam, next, 'assigned', reason);
      if (status === 'published') {
        tellInvigilator(data, exam, duty.staffId, 'replaced');
        tellInvigilator(data, exam, staffId, 'published');
      }
    },
    view: ({ data, session, row }) => dutyBoard(data, session, row.exam),
  }),

  command<ExamReasonCommand, Held>({
    path: '/examinations/exams/:examId/duties/:dutyId/cancellation',
    permission: 'invigilation.manage',
    shape: shapes.reason,
    find: findDuty,
    refusal: ({ data, session, row }) => dutyRefusal(data, session, row),
    versionOf: ({ duty }) => duty.version,
    run: ({ data, session, row: { exam, duty }, body }) => {
      const known = duty.status === 'published';
      duty.status = 'cancelled';
      duty.version += 1;
      addExamEvent(data, session, duty.events, 'duty_cancelled', body.reason.trim());
      dutyAudit(data, session, exam, duty, 'status_changed', body.reason.trim());
      if (known) tellInvigilator(data, exam, duty.staffId, 'cancelled');
    },
    view: ({ data, session, row }) => dutyBoard(data, session, row.exam),
  }),

  http.get(url('/examinations/exams/:examId/admit-cards'), async (info) => {
    const context = await open(info, 'admit_cards.manage');
    if (context instanceof Response) return context;
    const wrong = filtersOf(info.request, { state: states }, []);
    if (wrong) return wrong;
    const data = context.read();
    const exam = findExam(data, context.session, info.params as Record<string, string>);
    return exam
      ? HttpResponse.json(cardList(data, context.session, exam, info.request, context.empty))
      : missing();
  }),

  command<AdmitCardIssue, ExamRow>({
    path: '/examinations/exams/:examId/admit-cards',
    permission: 'admit_cards.manage',
    shape: shapes.cards,
    find: findExam,
    refusal: ({ data, session, row }) => blocked(data, session, row, 'admit_cards.manage'),
    run: ({ data, session, row: exam, body }) => {
      if (exam.schedules.length === 0) return conflict('cards', 'no_schedule');
      const sits = new Set(candidates(data, exam).map((item) => item.studentId));
      const fields: Fields = {};
      body.studentIds.forEach((id, index) => {
        const at = `studentIds.${index}`;
        if (!sits.has(id)) fields[at] = 'not_eligible';
        else if (data.admitCards.some((row) => row.examId === exam.id && row.studentId === id)) {
          fields[at] = 'already_issued';
        } else {
          const block = cardBlock(data, exam, id);
          if (block) fields[at] = block;
        }
      });
      // All or none, so nobody has to find out which half went through.
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      for (const id of body.studentIds) issueCard(data, session, exam, id, '');
      addExamEvent(
        data,
        session,
        exam.events,
        'admit_cards_issued',
        String(body.studentIds.length),
      );
    },
    view: ({ data, session, row, request }) => cardList(data, session, row, request),
  }),

  command<AdmitCardReissue, ExamRow>({
    path: '/examinations/exams/:examId/admit-cards/:studentId/reissue',
    permission: 'admit_cards.manage',
    shape: shapes.reissue,
    find: (data, session, params) => {
      const exam = findExam(data, session, params);
      const has = data.admitCards.some(
        (row) => row.examId === exam?.id && row.studentId === params.studentId,
      );
      return has ? exam : undefined;
    },
    refusal: ({ data, session, row }) => blocked(data, session, row, 'admit_cards.manage'),
    run: ({ data, session, row: exam, body, params }) => {
      const studentId = params.studentId!;
      const block = cardBlock(data, exam, studentId);
      if (block) return conflict('cards', block);
      if (!candidates(data, exam).some((item) => item.studentId === studentId)) {
        return conflict('cards', 'not_eligible');
      }
      const issue = Math.max(
        ...data.admitCards
          .filter((row) => row.examId === exam.id && row.studentId === studentId)
          .map((row) => row.issue),
      );
      if (body.issue !== issue) return stale();
      issueCard(data, session, exam, studentId, body.reason.trim());
    },
    view: ({ data, session, row, request }) => cardList(data, session, row, request),
  }),
];
