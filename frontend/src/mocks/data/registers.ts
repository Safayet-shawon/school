import type {
  AttendanceBlock,
  AttendanceChange,
  AttendanceCheckpoint,
  AttendanceCorrection,
  AttendanceCounts,
  AttendanceEntry,
  AttendancePolicy,
  AttendanceRegister,
  AttendanceState,
  AttendanceStudent,
  AttendanceValue,
  CorrectionPolicy,
  LocalizedText,
  RegisterSummary,
  RoleId,
  Session,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { addDays, lengthOf, minutesOf, weekdayOf } from '@/shared/school-time';
import { clock, today } from '../clock';
import { looseCovers } from './covers';
import { yearClosed } from './links';
import { openRoles } from './modules';
import { actorName } from './names';
import { currentPolicy } from './policies';
import {
  dayPlan,
  lessonsOn,
  personRef,
  reachesCourse,
  roomRef,
  sectionBy,
  sectionRef,
  subjectRef,
  templateBy,
  type PlanningPermission,
} from './schedule';
import { memberOf, studentName, yearRef } from './students';
import type {
  AttendanceCorrectionRow,
  Dataset,
  EnrollmentRow,
  RegisterChangeRow,
  RegisterEntryRow,
  RegisterRow,
} from './types';

/** A lesson on a date with everything a register needs to know, started or not. */
export interface LessonFacts {
  id: string;
  date: string;
  timetableId: string | null;
  yearId: string;
  sectionId: string;
  subjectId: string;
  shiftId: string;
  roomId: string | null;
  regularTeacherId: string | null;
  /** Whoever stands in the class: the substitute when there is one. */
  teacherId: string | null;
  substitute: boolean;
  period: LocalizedText;
  startsAt: string;
  endsAt: string;
  paused: boolean;
  checkpoint: AttendanceCheckpoint;
  official: boolean;
  /** Another lesson of this date already holds the register this one would be. */
  duplicate: boolean;
  /** A draft whose lesson no longer takes place: its cover ended, or another routine replaced it. */
  gone: boolean;
  row: RegisterRow | undefined;
}

export const attendancePolicyOn = (data: Dataset, day: string) =>
  currentPolicy(data, 'attendance', day);

/** The rules a register was taken by. A later revision never changes a saved one. */
export const policyOf = (data: Dataset, { row, date }: Pick<LessonFacts, 'row' | 'date'>) =>
  (row && data.policies.attendance.find((item) => item.revision === row.policyRevision)) ??
  attendancePolicyOn(data, date);

const correctionPolicy = (data: Dataset): CorrectionPolicy =>
  currentPolicy(data, 'corrections', today()).corrections!;

/** When the longest break of a day ends. That is the tiffin break in every routine here. */
function breakEnd(data: Dataset, templateId: string, day: string) {
  const breaks = (dayPlan(templateBy(data, templateId), weekdayOf(day))?.periods ?? []).filter(
    (period) => period.kind === 'break',
  );
  return breaks.sort((a, b) => lengthOf(b) - lengthOf(a))[0]?.endsAt;
}

const fromRow = (row: RegisterRow): LessonFacts => ({
  id: row.id,
  date: row.date,
  timetableId: row.timetableId,
  yearId: row.yearId,
  sectionId: row.sectionId,
  subjectId: row.subjectId,
  shiftId: row.shiftId,
  roomId: row.roomId,
  regularTeacherId: row.regularTeacherId,
  teacherId: row.teacherId,
  substitute: row.substitute,
  period: row.period,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  paused: false,
  checkpoint: row.checkpoint,
  official: row.official,
  duplicate: false,
  gone: false,
  row,
});

/** What a new register writes down about its lesson. */
export const lessonOf = (facts: LessonFacts) => ({
  id: facts.id,
  date: facts.date,
  timetableId: facts.timetableId,
  yearId: facts.yearId,
  sectionId: facts.sectionId,
  subjectId: facts.subjectId,
  shiftId: facts.shiftId,
  roomId: facts.roomId,
  regularTeacherId: facts.regularTeacherId,
  teacherId: facts.teacherId,
  substitute: facts.substitute,
  period: facts.period,
  startsAt: facts.startsAt,
  endsAt: facts.endsAt,
  checkpoint: facts.checkpoint,
  official: facts.official,
});

/**
 * Every lesson of a date with its register. Which lesson is the first of the day, or the first
 * after the break, follows from the published routine and never from fixed times. A submitted
 * register keeps what was written down then, also when its lesson is gone. A draft of such a
 * lesson is kept to read, but it is nobody's any more and stands in the way of no other lesson.
 */
export function factsOn(data: Dataset, day: string): LessonFacts[] {
  const saved = new Map(
    data.registers.filter((row) => row.date === day).map((row) => [row.id, row]),
  );
  const rules = attendancePolicyOn(data, day).attendance!;
  const lessons = lessonsOn(data, day);
  const running = lessons.filter((item) => !item.paused);

  const checkpoints = new Map<string, { first: string; second: string | undefined }>();
  for (const { section, timetable, id } of running) {
    if (checkpoints.has(section.id)) continue;
    const end = breakEnd(data, timetable.templateId, day);
    // Lessons come in the order of the day, so the first match is the first lesson.
    const second = running.find(
      (item) => item.section.id === section.id && end !== undefined && item.period.startsAt >= end,
    )?.id;
    checkpoints.set(section.id, { first: id, second: second === id ? undefined : second });
  }

  const planned = [
    ...lessons.map((lesson): LessonFacts => {
      const own = checkpoints.get(lesson.section.id);
      const checkpoint =
        own?.first === lesson.id
          ? 'start_of_day'
          : own?.second === lesson.id
            ? 'after_break'
            : 'lesson';
      // On a day without a lesson after the break, the first lesson decides.
      const official =
        rules.officialCheckpoint === 'after_break' ? (own?.second ?? own?.first) : own?.first;
      return {
        id: lesson.id,
        date: day,
        timetableId: lesson.timetable.id,
        yearId: lesson.section.yearId,
        sectionId: lesson.section.id,
        subjectId: lesson.entry.subjectId,
        shiftId: lesson.section.shiftId,
        roomId: lesson.entry.roomId,
        regularTeacherId: lesson.entry.teacherId,
        teacherId: lesson.cover?.teacherId ?? lesson.entry.teacherId,
        substitute: lesson.cover !== undefined,
        period: lesson.period.name,
        startsAt: lesson.period.startsAt,
        endsAt: lesson.period.endsAt,
        paused: lesson.paused,
        checkpoint,
        official: official === lesson.id,
        duplicate: false,
        gone: false,
        row: undefined,
      };
    }),
    // Without a routine nobody can say which lesson is the first, so these are plain lessons.
    ...looseCovers(data, day).map(({ row, ...lesson }): LessonFacts => ({
      id: lesson.id,
      date: day,
      timetableId: null,
      yearId: sectionBy(data, row.sectionId)!.yearId,
      sectionId: row.sectionId,
      subjectId: row.subjectId,
      shiftId: lesson.shiftId,
      roomId: row.roomId,
      regularTeacherId: row.regularTeacherId,
      teacherId: row.teacherId,
      substitute: true,
      period: lesson.period.name,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      paused: lesson.state === 'paused',
      checkpoint: 'lesson',
      official: false,
      duplicate: false,
      gone: false,
      row: undefined,
    })),
  ];

  const known = new Set(planned.map((item) => item.id));
  const isGone = (row: RegisterRow) => row.state === 'draft' && !known.has(row.id);
  const started = [...saved.values()].filter((row) => !isGone(row));
  const facts = planned.map((item): LessonFacts => {
    const row = saved.get(item.id);
    if (!row) {
      return {
        ...item,
        duplicate: started.some(
          (other) =>
            other.sectionId === item.sectionId &&
            ((item.checkpoint !== 'lesson' && other.checkpoint === item.checkpoint) ||
              (item.official && other.official) ||
              (other.startsAt === item.startsAt && other.subjectId === item.subjectId)),
        ),
      };
    }
    // Until it is submitted, a register follows whoever really takes the lesson.
    const { teacherId, substitute, regularTeacherId, paused } = item;
    return row.state === 'draft'
      ? { ...fromRow(row), teacherId, substitute, regularTeacherId, paused }
      : fromRow(row);
  });
  const left = [...saved.values()]
    .filter((row) => !known.has(row.id))
    .map((row): LessonFacts =>
      isGone(row)
        ? { ...fromRow(row), teacherId: null, substitute: false, official: false, gone: true }
        : fromRow(row),
    );
  return [...facts, ...left].sort(
    (a, b) => a.startsAt.localeCompare(b.startsAt) || a.sectionId.localeCompare(b.sectionId),
  );
}

/** The date is part of the ID of a lesson, and a cover knows its own. */
export function dateOfLesson(data: Dataset, lessonId: string) {
  const day = /^(\d{4}-\d{2}-\d{2})~/.exec(lessonId)?.[1];
  return day ?? data.covers.find((row) => `cover~${row.id}` === lessonId)?.date;
}

export function findFacts(data: Dataset, lessonId: string) {
  const day =
    data.registers.find((row) => row.id === lessonId)?.date ?? dateOfLesson(data, lessonId);
  return day ? factsOn(data, day).find((item) => item.id === lessonId) : undefined;
}

type Place = Pick<
  LessonFacts,
  'date' | 'sectionId' | 'subjectId' | 'regularTeacherId' | 'teacherId' | 'substitute'
>;

const acting: ReadonlySet<PlanningPermission> = new Set([
  'attendance.record',
  'attendance.submit',
  'attendance_corrections.request',
  'classroom.record',
  'discipline.report',
  'discipline.verify',
]);

/** Whether someone's own part in a course was taken away, whatever a routine still says. */
export function assignmentEnded(
  data: Dataset,
  session: Session,
  { sectionId, subjectId }: Pick<Place, 'sectionId' | 'subjectId'>,
) {
  const section = sectionBy(data, sectionId)!;
  const own = data.assignments.filter(
    (row) =>
      row.memberId === session.membership?.id &&
      row.role === 'subject_teacher' &&
      reachesSection(row.scope, section, subjectId),
  );
  return own.length > 0 && own.every((row) => row.revokedAt);
}

/** The subject plan names this person for the course, and nobody ended their part in it. */
export const plannedFor = (
  data: Dataset,
  session: Session,
  course: Pick<Place, 'sectionId' | 'subjectId'>,
) =>
  !assignmentEnded(data, session, course) &&
  data.mappings.some(
    (row) =>
      row.status === 'active' &&
      row.subjectId === course.subjectId &&
      row.teachers.some(
        (item) => item.sectionId === course.sectionId && item.teacherId === session.user.id,
      ),
  );

/**
 * Whether a permission reaches one lesson. There are three ways: a role that covers the section
 * or its subject, the published routine and the subject plan that both name the person, or a
 * cover. A substitute works in that one lesson, on its own date, and can read it beforehand.
 * The permission itself is always needed as well.
 */
export function reachesLesson(
  data: Dataset,
  session: Session,
  permission: PlanningPermission,
  place: Place,
): boolean {
  if (reachesCourse(session, permission, sectionBy(data, place.sectionId), place.subjectId)) {
    return true;
  }
  if (!can(session, permission)) return false;
  const me = session.user.id;
  if (place.substitute) {
    if (place.teacherId === me) {
      return acting.has(permission) ? place.date === today() : place.date >= today();
    }
    if (acting.has(permission)) return false;
  }
  return place.regularTeacherId === me && plannedFor(data, session, place);
}

/** A student's place on a date. Whoever moved that day counts in the new section only. */
function placeOn(data: Dataset, studentId: string, day: string): EnrollmentRow | undefined {
  return data.enrollments
    .filter(
      (row) =>
        row.studentId === studentId && row.startsOn <= day && (!row.endsOn || row.endsOn >= day),
    )
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn) || Number(!a.endsOn) - Number(!b.endsOn))
    .at(-1);
}

/** Who belonged to a section on a date, in the order of their rolls. */
export const rosterOn = (data: Dataset, sectionId: string, day: string) =>
  data.enrollments
    .filter((row) => row.sectionId === sectionId && placeOn(data, row.studentId, day) === row)
    .sort((a, b) => a.roll - b.roll);

/** The rows of a register. A submitted one keeps its students for good. */
export function entriesOf(
  data: Dataset,
  { row, sectionId, date }: Pick<LessonFacts, 'row' | 'sectionId' | 'date'>,
): RegisterEntryRow[] {
  if (row?.state === 'submitted') return row.entries;
  const marked = new Map(row?.entries.map((entry) => [entry.studentId, entry]));
  return rosterOn(data, sectionId, date).map(({ id, studentId, roll }) => ({
    ...(marked.get(studentId) ?? { status: 'unmarked' as const }),
    studentId,
    enrollmentId: id,
    roll,
  }));
}

export function countsOf(entries: readonly Pick<RegisterEntryRow, 'status'>[]): AttendanceCounts {
  const counts: AttendanceCounts = {
    total: entries.length,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    unmarked: 0,
  };
  for (const { status } of entries) counts[status] += 1;
  return counts;
}

const startOf = ({ date, startsAt }: Pick<LessonFacts, 'date' | 'startsAt'>) =>
  `${date}T${startsAt}`;
const now = () => clock.now.slice(0, 16);

/** Minutes until a lesson starts. Negative once it has begun. */
export function minutesUntil({ date, startsAt }: Pick<LessonFacts, 'date' | 'startsAt'>) {
  const days = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000;
  return days * 1440 + minutesOf(startsAt) - minutesOf(clock.now.slice(11, 16));
}

/** The school asks for this register: it is the official one or the second time of the day. */
export function isRequired(facts: LessonFacts, rules: AttendancePolicy) {
  return (
    !facts.paused &&
    !facts.duplicate &&
    !facts.gone &&
    facts.date >= rules.registersFrom &&
    (facts.official || (rules.secondCheckpoint && facts.checkpoint !== 'lesson'))
  );
}

/** Whether the lesson has begun without the register the school asks for. */
export function isOverdue(data: Dataset, facts: LessonFacts) {
  const rules = policyOf(data, facts).attendance!;
  return (
    facts.row?.state !== 'submitted' &&
    isRequired(facts, rules) &&
    startOf(facts) <= now() &&
    !yearClosed(data, facts.yearId)
  );
}

/** Why a register cannot be taken now, or nothing. */
export function blockOf(
  data: Dataset,
  session: Session,
  facts: LessonFacts,
): AttendanceBlock | null {
  const rules = policyOf(data, facts).attendance!;
  if (facts.gone) return 'lesson_gone';
  if (facts.paused) return 'paused';
  if (yearClosed(data, facts.yearId)) return 'year_closed';
  if (facts.duplicate) return 'duplicate';
  if (facts.date < rules.registersFrom || (!isRequired(facts, rules) && !rules.lessonAttendance)) {
    return 'not_in_policy';
  }
  if (minutesUntil(facts) > rules.opensBeforeMinutes) return 'too_early';
  const late = addDays(facts.date, rules.submitWithinDays) < today();
  return late && !reachesPlace(data, session, 'attendance_corrections.decide', facts)
    ? 'too_late'
    : null;
}

const reachesPlace = (
  data: Dataset,
  session: Session,
  permission: PlanningPermission,
  { sectionId, subjectId }: Pick<Place, 'sectionId' | 'subjectId'>,
) => reachesCourse(session, permission, sectionBy(data, sectionId), subjectId);

const holdsOneOf = (data: Dataset, session: Session, roles: readonly RoleId[]) =>
  openRoles(data, session).some(({ role }) => roles.includes(role));

export type RequestRefusal = 'role' | 'window' | 'year_closed' | 'open_correction';

/** Why this person cannot ask for a correction, following the school's correction policy. */
export function requestRefusal(
  data: Dataset,
  session: Session,
  { id, date, yearId }: Pick<LessonFacts, 'id' | 'date' | 'yearId'>,
): RequestRefusal | null {
  const rules = correctionPolicy(data);
  if (!holdsOneOf(data, session, rules.requestedBy)) return 'role';
  if (yearClosed(data, yearId) && !rules.allowInClosedYear) return 'year_closed';
  if (addDays(date, rules.windowDays) < today()) return 'window';
  return data.corrections.some((row) => row.registerId === id && row.status === 'requested')
    ? 'open_correction'
    : null;
}

export const reasonRequired = (data: Dataset) => correctionPolicy(data).reasonRequired;

export type DecisionRefusal = 'role' | 'own_request' | 'year_closed';

export function decisionRefusal(
  data: Dataset,
  session: Session,
  row: AttendanceCorrectionRow,
): DecisionRefusal | null {
  const rules = correctionPolicy(data);
  const register = data.registers.find((item) => item.id === row.registerId)!;
  if (
    !reachesPlace(data, session, 'attendance_corrections.decide', register) ||
    !holdsOneOf(data, session, rules.approvedBy)
  ) {
    return 'role';
  }
  // Two people for every change of an official record.
  if (row.requestedById === session.user.id) return 'own_request';
  return yearClosed(data, register.yearId) && !rules.allowInClosedYear ? 'year_closed' : null;
}

export function studentRef(data: Dataset, studentId: string, roll: number): AttendanceStudent {
  const student = data.students.find((row) => row.id === studentId)!;
  return {
    id: studentId,
    name: studentName(data, student),
    institutionalId: memberOf(data, student).institutionalId,
    roll,
  };
}

export const valueOf = (entry: Partial<RegisterEntryRow>): AttendanceValue => ({
  status: entry.status ?? 'unmarked',
  minutesLate: entry.minutesLate ?? null,
  leftAt: entry.leftAt ?? null,
  note: entry.note ?? '',
});

export const sameValue = (a: AttendanceValue, b: AttendanceValue) =>
  a.status === b.status &&
  a.minutesLate === b.minutesLate &&
  a.leftAt === b.leftAt &&
  a.note === b.note;

const changeView = (
  data: Dataset,
  { studentId, before, after }: RegisterChangeRow,
): AttendanceChange => ({
  student: {
    id: studentId,
    name: studentName(
      data,
      data.students.find((row) => row.id === studentId)!,
    ),
  },
  before,
  after,
});

export const stateOfRegister = ({ row }: LessonFacts): AttendanceState => row?.state ?? 'scheduled';

export function registerSummary(
  data: Dataset,
  session: Session,
  facts: LessonFacts,
): RegisterSummary {
  const { row } = facts;
  const state = stateOfRegister(facts);
  const blocked = state === 'submitted' ? null : blockOf(data, session, facts);
  const free = state !== 'submitted' && !blocked;
  return {
    id: facts.id,
    version: row?.version ?? 0,
    state,
    date: facts.date,
    checkpoint: facts.checkpoint,
    official: facts.official,
    section: sectionRef(data, facts.sectionId),
    subject: subjectRef(data, facts.subjectId),
    shiftId: facts.shiftId,
    room: roomRef(data, facts.roomId),
    teacher: facts.teacherId ? personRef(data, facts.teacherId) : null,
    substitute: facts.substitute,
    period: facts.period,
    startsAt: facts.startsAt,
    endsAt: facts.endsAt,
    counts: row ? countsOf(entriesOf(data, facts)) : null,
    overdue: isOverdue(data, facts),
    blocked,
    mayRecord: free && reachesLesson(data, session, 'attendance.record', facts),
    maySubmit: free && reachesLesson(data, session, 'attendance.submit', facts),
    mayRequest:
      state === 'submitted' &&
      reachesLesson(data, session, 'attendance_corrections.request', facts) &&
      requestRefusal(data, session, facts) === null,
    openCorrection: data.corrections.some(
      (item) => item.registerId === facts.id && item.status === 'requested',
    ),
  };
}

export function registerView(
  data: Dataset,
  session: Session,
  facts: LessonFacts,
): AttendanceRegister {
  const { row } = facts;
  const policy = policyOf(data, facts);
  const rules = policy.attendance!;
  return {
    ...registerSummary(data, session, facts),
    year: yearRef(data, facts.yearId),
    policy: {
      revision: policy.revision,
      sample: policy.demonstration,
      lateAfterMinutes: rules.lateAfterMinutes,
      absentAfterMinutes: rules.absentAfterMinutes,
      trackEarlyExit: rules.trackEarlyExit,
    },
    entries: entriesOf(data, facts).map((entry): AttendanceEntry => ({
      student: studentRef(data, entry.studentId, entry.roll),
      ...valueOf(entry),
    })),
    savedBy: row ? actorName(data, row.savedById) : null,
    savedAt: row?.savedAt ?? null,
    submittedBy: row?.submittedById ? actorName(data, row.submittedById) : null,
    submittedAt: row?.submittedAt ?? null,
    told: new Set(
      data.absenceNotices.filter((item) => item.registerId === facts.id).map((item) => item.userId),
    ).size,
    history: (row?.events ?? [])
      .map(({ byId, changes, ...event }) => ({
        ...event,
        by: actorName(data, byId),
        changes: changes.map((change) => changeView(data, change)),
      }))
      .reverse(),
  };
}

export function correctionView(
  data: Dataset,
  session: Session,
  row: AttendanceCorrectionRow,
): AttendanceCorrection {
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    session: registerSummary(data, session, findFacts(data, row.registerId)!),
    reason: row.reason,
    changes: row.changes.map((change) => changeView(data, change)),
    requestedBy: actorName(data, row.requestedById),
    requestedAt: row.requestedAt,
    decidedBy: row.decidedById ? actorName(data, row.decidedById) : null,
    decidedAt: row.decidedAt,
    note: row.note,
    mayDecide: row.status === 'requested' && decisionRefusal(data, session, row) === null,
  };
}

/** Names a register in the history: the section, the date and the period. */
export function registerName(
  data: Dataset,
  facts: Pick<LessonFacts, 'sectionId' | 'date' | 'period'>,
) {
  const { name } = sectionRef(data, facts.sectionId);
  return {
    en: `${name.en}, ${facts.date}, ${facts.period.en}`,
    bn: `${name.bn}, ${facts.date}, ${facts.period.bn}`,
  };
}

const statusNames: Record<AttendanceValue['status'], LocalizedText> = {
  unmarked: { en: 'not marked', bn: 'চিহ্নিত নয়' },
  present: { en: 'present', bn: 'উপস্থিত' },
  absent: { en: 'absent', bn: 'অনুপস্থিত' },
  late: { en: 'late', bn: 'দেরিতে' },
  excused: { en: 'excused', bn: 'অনুমোদিত অনুপস্থিতি' },
};

/** One changed student in words, for the school's history. */
export function auditChange(data: Dataset, { studentId, before, after }: RegisterChangeRow) {
  const name = studentName(
    data,
    data.students.find((row) => row.id === studentId)!,
  );
  const words = (value: AttendanceValue) => {
    const extra = [value.minutesLate && `+${value.minutesLate} min`, value.leftAt, value.note]
      .filter(Boolean)
      .map((item) => `, ${item}`)
      .join('');
    return {
      en: `${name.en}: ${statusNames[value.status].en}${extra}`,
      bn: `${name.bn}: ${statusNames[value.status].bn}${extra}`,
    };
  };
  return { field: 'status', before: words(before), after: words(after) };
}

const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

/**
 * Guardians who may hear about a child at this moment: the link to this very child is verified,
 * the account is not suspended, and it still holds the role of a guardian. Asked again for every
 * message, because each of the three can end between two of them.
 */
export const guardiansOf = (data: Dataset, studentId: string) =>
  new Set(
    data.guardianLinks.flatMap((link) => {
      const member =
        link.studentId === studentId && link.status === 'verified' && link.memberId
          ? data.members.find((row) => row.id === link.memberId)
          : undefined;
      const holds = data.assignments.some(
        (row) => row.memberId === member?.id && row.role === 'guardian' && !row.revokedAt,
      );
      return member && member.status !== 'suspended' && holds ? [member.userId] : [];
    }),
  );

/**
 * Tells verified guardians about an absence, inside this demo only. Nobody is told twice about
 * one child on one date, whatever is sent again, and other registers of the day add nothing.
 */
export function tellOfAbsences(data: Dataset, facts: LessonFacts, studentIds: readonly string[]) {
  const rules = policyOf(data, facts).attendance!;
  if (!rules.tellGuardians || !(facts.official || facts.checkpoint !== 'lesson')) return;
  for (const studentId of studentIds) {
    const name = studentName(
      data,
      data.students.find((row) => row.id === studentId)!,
    );
    for (const userId of guardiansOf(data, studentId)) {
      const told = data.absenceNotices.some(
        (row) => row.date === facts.date && row.studentId === studentId && row.userId === userId,
      );
      if (told) continue;
      data.absenceNotices.push({ date: facts.date, studentId, userId, registerId: facts.id });
      data.notifications.unshift({
        id: nextId(data, 'ntf'),
        kind: 'attendance',
        title: {
          en: `${name.en} was marked absent on ${facts.date}, ${facts.period.en}`,
          bn: `${facts.date} তারিখ ${facts.period.bn}-এ ${name.bn}-কে অনুপস্থিত দেখানো হয়েছে`,
        },
        at: clock.now,
        target: 'children',
        studentId,
        to: { userId },
      });
    }
  }
}

/**
 * Those who heard about an absence that turned out to be wrong hear that as well, as long as
 * they are still a guardian of this child.
 */
export function tellOfCorrections(
  data: Dataset,
  facts: LessonFacts,
  studentIds: readonly string[],
) {
  for (const notice of data.absenceNotices) {
    if (notice.registerId !== facts.id || !studentIds.includes(notice.studentId)) continue;
    if (!guardiansOf(data, notice.studentId).has(notice.userId)) continue;
    const name = studentName(
      data,
      data.students.find((row) => row.id === notice.studentId)!,
    );
    data.notifications.unshift({
      id: nextId(data, 'ntf'),
      kind: 'attendance',
      title: {
        en: `Corrected: ${name.en} was not absent on ${facts.date}, ${facts.period.en}`,
        bn: `সংশোধিত: ${facts.date} তারিখ ${facts.period.bn}-এ ${name.bn} অনুপস্থিত ছিল না`,
      },
      at: clock.now,
      target: 'children',
      studentId: notice.studentId,
      to: { userId: notice.userId },
    });
  }
}
