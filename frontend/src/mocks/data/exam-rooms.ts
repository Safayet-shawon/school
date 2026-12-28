import type {
  AdmitCardEntry,
  ClearanceState,
  DutyBoard,
  DutyProblem,
  ExamSessionInput,
  InvigilationDuty,
  Seat,
  SeatingPlan,
  SeatingProblem,
  SeatingRequest,
  SeatingSuggestion,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { timesOverlap, weekdayOf } from '@/shared/school-time';
import { clearanceState } from './discipline-reports';
import type { AdmitCardRow, DutyRow, ExamRow, SeatingRow } from './exam-types';
import {
  bySessionTime,
  examBy,
  examSummary,
  historyOf,
  otherSessions,
  publishedSchedule,
  scheduleItem,
  sessionOfExam,
  studentsOfSession,
} from './examinations';
import { yearClosed } from './links';
import { actorName } from './names';
import { studentRef } from './registers';
import { lessonsOn, personRef, roomRef, sectionBy, sectionRef } from './schedule';
import type { Dataset } from './types';

export const isRunning = (data: Dataset, row: ExamRow) =>
  !row.cancelled && !yearClosed(data, row.config.yearId);

/* ---------------------------------------------------------------- Seating */

const roomBy = (data: Dataset, id: string) => data.rooms.find((row) => row.id === id);
const at = (seat: Seat) => `${seat.roomId} ${seat.row} ${seat.column}`;

/** Takes the sections in turn, so that neighbours come from different ones as long as possible. */
function mixed<T extends { sectionId: string }>(students: readonly T[]) {
  const lists = [...new Set(students.map((item) => item.sectionId))].map((id) =>
    students.filter((item) => item.sectionId === id),
  );
  const longest = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length: longest }, (_, index) =>
    lists.flatMap((list) => list[index] ?? []),
  ).flat();
}

/** Fixed rules, no guessing: room by room, row by row, and never past the capacity of a room. */
export function suggestSeats(
  data: Dataset,
  item: ExamSessionInput,
  { rooms, order }: SeatingRequest,
): SeatingSuggestion {
  const listed = studentsOfSession(data, item);
  const students = order === 'mixed' ? mixed(listed) : listed;
  const places = rooms.flatMap(({ roomId, rows, columns }) =>
    Array.from({ length: rows * columns }, (_, index) => ({
      roomId,
      row: Math.floor(index / columns) + 1,
      column: (index % columns) + 1,
    })).slice(0, roomBy(data, roomId)?.capacity ?? 0),
  );
  return {
    seats: students.slice(0, places.length).map(({ studentId }, index) => ({
      studentId,
      ...places[index]!,
    })),
    unassigned: students.slice(places.length).map((student) => student.studentId),
  };
}

/** Another session, or the seating plan of one, holds this room at the same time. */
function isBusy(data: Dataset, exam: ExamRow, item: ExamSessionInput, roomId: string) {
  const meets = (other: ExamSessionInput | undefined) =>
    other !== undefined &&
    other.id !== item.id &&
    other.date === item.date &&
    timesOverlap(other, item);
  const sessions = [...(publishedSchedule(exam)?.sessions ?? []), ...otherSessions(data, exam.id)];
  return (
    sessions.some((other) => meets(other) && other.roomIds.includes(roomId)) ||
    data.seating.some((row) => {
      const other = examBy(data, row.examId);
      const plan = row.published.at(-1);
      return (
        other !== undefined &&
        !other.cancelled &&
        meets(sessionOfExam(other, row.sessionId)) &&
        (plan?.rooms.some((room) => room.roomId === roomId) ?? false)
      );
    })
  );
}

export function seatingProblems(
  data: Dataset,
  exam: ExamRow,
  item: ExamSessionInput,
  { rooms, seats }: Pick<SeatingRow, 'rooms' | 'seats'>,
): SeatingProblem[] {
  const found: SeatingProblem[] = [];
  const add = (
    code: SeatingProblem['code'],
    more: Partial<SeatingProblem> = {},
    severity: SeatingProblem['severity'] = 'blocking',
  ) => found.push({ code, severity, studentId: null, roomId: null, count: 1, ...more });
  if (rooms.length === 0) add('no_rooms');
  const students = new Set(studentsOfSession(data, item).map((student) => student.studentId));
  const campusId = sectionBy(data, item.sectionIds[0]!)?.campusId;

  for (const { roomId, rows, columns } of rooms) {
    const room = roomBy(data, roomId);
    const right =
      room?.status === 'active' &&
      room.availability === 'available' &&
      room.campusId === campusId &&
      rooms.filter((other) => other.roomId === roomId).length === 1;
    if (!right) add('room_unavailable', { roomId });
    if (isBusy(data, exam, item, roomId)) add('room_busy', { roomId });
    const taken = seats.filter((seat) => seat.roomId === roomId);
    if (room && taken.length > room.capacity) {
      add('over_capacity', { roomId, count: taken.length - room.capacity });
    }
    for (const seat of taken) {
      if (seat.row > rows || seat.column > columns) {
        add('outside_room', { roomId, studentId: seat.studentId });
      }
    }
  }
  const seen = { students: new Set<string>(), seats: new Set<string>() };
  for (const seat of seats) {
    if (!rooms.some((room) => room.roomId === seat.roomId)) {
      add('outside_room', { roomId: seat.roomId, studentId: seat.studentId });
    }
    if (!students.has(seat.studentId)) add('not_eligible', { studentId: seat.studentId });
    if (seen.students.has(seat.studentId)) add('student_twice', { studentId: seat.studentId });
    if (seen.seats.has(at(seat))) {
      add('seat_twice', { studentId: seat.studentId, roomId: seat.roomId });
    }
    seen.students.add(seat.studentId);
    seen.seats.add(at(seat));
  }
  const without = [...students].filter((id) => !seen.students.has(id));
  if (without.length > 0) add('unassigned', { count: without.length });
  return found;
}

const samePlan = (a: Pick<SeatingRow, 'rooms' | 'seats'>, b: Pick<SeatingRow, 'rooms' | 'seats'>) =>
  JSON.stringify([a.rooms, a.seats]) === JSON.stringify([b.rooms, b.seats]);

export function seatingView(
  data: Dataset,
  session: Session,
  exam: ExamRow,
  item: ExamSessionInput,
): SeatingPlan {
  const row = data.seating.find((one) => one.examId === exam.id && one.sessionId === item.id);
  const last = row?.published.at(-1);
  const plan = row ?? { rooms: [], seats: [] };
  const problems = row ? seatingProblems(data, exam, item, row) : [];
  const edits = canEverywhere(session, 'seating.manage') && isRunning(data, exam);
  const campusId = sectionBy(data, item.sectionIds[0]!)?.campusId;
  const unchanged = row && last && samePlan(row, last);
  return {
    version: row?.version ?? 0,
    state: !row ? 'none' : unchanged ? 'published' : last ? 'changed' : 'draft',
    exam: { id: exam.id, name: exam.config.name },
    session: scheduleItem(data, exam, item),
    rooms: plan.rooms,
    seats: plan.seats,
    students: studentsOfSession(data, item).map(({ studentId, roll, sectionId }) => ({
      student: studentRef(data, studentId, roll),
      section: sectionRef(data, sectionId),
    })),
    choices: data.rooms
      .filter(
        (room) =>
          room.status === 'active' &&
          room.availability === 'available' &&
          room.campusId === campusId,
      )
      .map((room) => ({
        room: { id: room.id, name: room.name },
        capacity: room.capacity,
        busy: isBusy(data, exam, item, room.id),
      })),
    problems,
    versions: [...(row?.published ?? [])].reverse().map(({ byId, ...version }) => ({
      ...version,
      by: actorName(data, byId),
    })),
    may: {
      edit: edits,
      publish:
        edits &&
        row !== undefined &&
        !unchanged &&
        problems.every((problem) => problem.severity === 'warning'),
    },
  };
}

/* ----------------------------------------------------------------- Duties */

export const isActiveDuty = (row: DutyRow) => row.status === 'draft' || row.status === 'published';

/** Why somebody cannot take a duty. Asked again when it is published. */
export function dutyProblem(
  data: Dataset,
  exam: ExamRow,
  duty: Pick<DutyRow, 'sessionId' | 'staffId' | 'roomId'> & { id?: string },
): DutyProblem | null {
  const item = sessionOfExam(exam, duty.sessionId);
  if (!item?.roomIds.includes(duty.roomId)) return 'session_gone';
  const member = data.members.find((row) => row.userId === duty.staffId);
  if (member?.status !== 'active' || member.category !== 'teacher') return 'inactive';
  const others = data.duties.filter(
    (row) => row.id !== duty.id && row.staffId === duty.staffId && isActiveDuty(row),
  );
  if (others.some((row) => row.examId === exam.id && row.sessionId === item.id)) return 'twice';
  const meets = others.some((row) => {
    const other = examBy(data, row.examId);
    const held = other && !other.cancelled ? sessionOfExam(other, row.sessionId) : undefined;
    return held && held.date === item.date && timesOverlap(held, item);
  });
  if (meets) return 'overlapping_duty';
  const away = data.availability.some(
    (row) =>
      row.kind === 'teacher' &&
      row.recordId === duty.staffId &&
      row.strength === 'blocked' &&
      row.weekday === weekdayOf(item.date) &&
      timesOverlap(row, item),
  );
  if (away) return 'unavailable';
  // While a section sits an examination, its own lesson does not take place.
  const sitting = new Set(
    [...(publishedSchedule(exam)?.sessions ?? []), ...otherSessions(data, exam.id)]
      .filter((other) => other.date === item.date && timesOverlap(other, item))
      .flatMap((other) => other.sectionIds),
  );
  const teaches =
    lessonsOn(data, item.date).some(
      (lesson) =>
        !lesson.paused &&
        !sitting.has(lesson.section.id) &&
        lesson.entry.teacherId === duty.staffId &&
        timesOverlap(lesson.period, item),
    ) ||
    data.covers.some(
      (row) =>
        row.status === 'assigned' &&
        row.date === item.date &&
        row.teacherId === duty.staffId &&
        timesOverlap(row, item),
    );
  return teaches ? 'lesson' : null;
}

export function dutyView(data: Dataset, row: DutyRow): InvigilationDuty {
  const exam = examBy(data, row.examId)!;
  const item =
    sessionOfExam(exam, row.sessionId) ??
    exam.schedules.flatMap((one) => one.sessions).findLast((one) => one.id === row.sessionId)!;
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    session: scheduleItem(data, exam, item),
    room: roomRef(data, row.roomId)!,
    staff: personRef(data, row.staffId),
    history: historyOf(data, row.events),
  };
}

export function dutyBoard(data: Dataset, session: Session, exam: ExamRow): DutyBoard {
  const own = data.duties.filter((row) => row.examId === exam.id);
  const active = own.filter(isActiveDuty);
  const manages = canEverywhere(session, 'invigilation.manage') && isRunning(data, exam);
  return {
    exam: examSummary(data, session, exam),
    needs: [...(publishedSchedule(exam)?.sessions ?? [])].sort(bySessionTime).flatMap((item) =>
      item.roomIds.map((roomId) => ({
        session: scheduleItem(data, exam, item),
        room: roomRef(data, roomId)!,
        needed: exam.config.invigilatorsPerRoom,
        duties: active
          .filter((row) => row.sessionId === item.id && row.roomId === roomId)
          .map((row) => dutyView(data, row)),
      })),
    ),
    problems: active.flatMap((row) => {
      const code = dutyProblem(data, exam, row);
      return code ? [{ dutyId: row.id, code }] : [];
    }),
    past: own.filter((row) => !isActiveDuty(row)).map((row) => dutyView(data, row)),
    may: {
      assign: manages && exam.schedules.length > 0,
      publish: manages && active.some((row) => row.status === 'draft'),
    },
  };
}

/** How many places at rooms still have nobody, or somebody who cannot come. */
export function openPlaces(data: Dataset, exam: ExamRow) {
  if (!isRunning(data, exam)) return 0;
  return (publishedSchedule(exam)?.sessions ?? [])
    .flatMap((item) => item.roomIds.map((roomId) => ({ item, roomId })))
    .reduce((open, { item, roomId }) => {
      const held = data.duties.filter(
        (row) =>
          row.examId === exam.id &&
          row.sessionId === item.id &&
          row.roomId === roomId &&
          row.status === 'published' &&
          dutyProblem(data, exam, row) === null,
      ).length;
      return open + Math.max(0, exam.config.invigilatorsPerRoom - held);
    }, 0);
}

/* ------------------------------------------------------------ Admit cards */

export const clearanceOf = (data: Dataset, studentId: string): ClearanceState =>
  clearanceState(
    data,
    studentId,
    data.clearances.find((row) => row.studentId === studentId),
  );

/** Everybody who sits at least one session, with the section and the sessions. */
export function candidates(data: Dataset, exam: ExamRow) {
  const found = new Map<
    string,
    { studentId: string; roll: number; sectionId: string; sessions: string[] }
  >();
  for (const item of [...(publishedSchedule(exam)?.sessions ?? [])].sort(bySessionTime)) {
    for (const student of studentsOfSession(data, item)) {
      const known = found.get(student.studentId);
      if (known) known.sessions.push(item.id);
      else found.set(student.studentId, { ...student, sessions: [item.id] });
    }
  }
  return [...found.values()];
}

/**
 * A card is held back only by a restriction that a person decided, that an approved policy allows
 * and that still fits the present cases. A warning, a review or an open decision never does.
 */
export const cardBlock = (data: Dataset, exam: ExamRow, studentId: string) => {
  if (!isRunning(data, exam)) return 'cancelled' as const;
  if (exam.schedules.length === 0) return 'no_schedule' as const;
  return clearanceOf(data, studentId) === 'restricted' ? ('restricted' as const) : null;
};

export function cardEntry(
  data: Dataset,
  exam: ExamRow,
  { studentId, roll, sectionId, sessions }: ReturnType<typeof candidates>[number],
): AdmitCardEntry {
  const view = ({ examId: _, studentId: __, byId, ...card }: AdmitCardRow) => ({
    ...card,
    by: actorName(data, byId),
  });
  const cards = data.admitCards
    .filter((row) => row.examId === exam.id && row.studentId === studentId)
    .sort((a, b) => b.issue - a.issue)
    .map(view);
  const [card = null, ...history] = cards;
  return {
    student: studentRef(data, studentId, roll),
    section: sectionRef(data, sectionId),
    clearance: clearanceOf(data, studentId),
    blocked: cardBlock(data, exam, studentId),
    card,
    outdated: card !== null && card.scheduleVersion < (publishedSchedule(exam)?.version ?? 0),
    history,
    sessions,
  };
}
