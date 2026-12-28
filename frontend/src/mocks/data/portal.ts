import type {
  AttendanceTally,
  OwnAdmitCard,
  OwnAttendance,
  OwnAttendanceRules,
  OwnCalendarEvent,
  OwnCorrectiveTask,
  OwnExam,
  OwnExamSession,
  OwnHomework,
  OwnReport,
  OwnSubject,
  OwnSupport,
  OwnSupportStep,
  ReportPeriod,
  Session,
} from '@/api/types';
import { periodOf } from '@/shared/attendance/period';
import { addDays } from '@/shared/school-time';
import { clock, today } from '../clock';
import { attendanceOfStudent } from './attendance-reports';
import {
  isActive,
  reviewDayOf,
  reviewLessonOf,
  rulesOn,
  statusOf,
  taskState,
  warningOf,
  wordsOf,
} from './discipline';
import { ownResults } from './exam-results';
import { cardEntry, isRunning } from './exam-rooms';
import type { ExamRow } from './exam-types';
import { bySessionTime, mappingReaches, publishedSchedule, scheduleItem } from './examinations';
import { followUpOf } from './follow-up';
import { plain } from './names';
import { attendancePolicyOn, rosterOn } from './registers';
import {
  calendarOn,
  eventView,
  personRef,
  roomRef,
  routineOn,
  sectionBy,
  sectionRef,
  subjectRef,
} from './schedule';
import { mainEnrollment, memberOf, sectionOf, studentName } from './students';
import type { CorrectiveTaskRow, Dataset, DisciplineCaseRow, StudentRow } from './types';

/**
 * What the portals show, worked out from the records that classes, examinations and support
 * already keep. Nothing is stored a second time. Whether somebody may read about a student is
 * decided before any of this, on every request.
 */
const sectionNow = (data: Dataset, studentId: string) => {
  const main = mainEnrollment(data, studentId);
  return main ? sectionOf(data, main) : undefined;
};

export function schoolDayFor(data: Dataset) {
  const { events, open } = calendarOn(data, today());
  return { date: today(), now: clock.now, open, events: events.map(eventView) };
}

/** Events for families. Dates such as "question papers due" are about the work of the staff. */
export const familyEvents = (data: Dataset, from: string, to: string): OwnCalendarEvent[] =>
  data.events
    .filter(
      (row) =>
        row.status === 'scheduled' &&
        row.category !== 'important_date' &&
        row.startsOn <= to &&
        row.endsOn >= from,
    )
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((row) => ({ ...eventView(row), startsOn: row.startsOn, endsOn: row.endsOn }));

/* --------------------------------------------------------------- Studies */

export function subjectsOf(data: Dataset, studentId: string): OwnSubject[] {
  const section = sectionNow(data, studentId);
  if (!section) return [];
  const entries = routineOn(data, section.id, today())?.entries ?? [];
  return data.mappings
    .filter(
      (row) =>
        row.status === 'active' &&
        row.yearId === section.yearId &&
        row.classId === section.classId &&
        mappingReaches(row, section),
    )
    .map((row): OwnSubject => ({
      subject: subjectRef(data, row.subjectId),
      category: data.subjects.find((item) => item.id === row.subjectId)!.category,
      requirement: row.requirement,
      teachers: row.teachers
        .filter((item) => item.sectionId === section.id)
        .map((item) => personRef(data, item.teacherId)),
      lessonsPerWeek: entries.filter((item) => item.subjectId === row.subjectId).length,
    }))
    .sort(
      (a, b) =>
        Number(a.requirement === 'optional') - Number(b.requirement === 'optional') ||
        b.lessonsPerWeek - a.lessonsPerWeek ||
        a.subject.name.en.localeCompare(b.subject.name.en),
    );
}

export function homeworkOf(data: Dataset, studentId: string): OwnHomework[] {
  const sectionId = sectionNow(data, studentId)?.id;
  return data.homework
    .filter(
      (row) =>
        row.sectionId === sectionId && row.status === 'published' && row.assignedOn <= today(),
    )
    .sort((a, b) => b.dueOn.localeCompare(a.dueOn))
    .map((row): OwnHomework => ({
      id: row.id,
      // Only the mark. What the teacher wrote beside it was written for colleagues.
      mark:
        followUpOf(data, row.id)?.marks.find((item) => item.studentId === studentId)?.mark ??
        'pending',
      kind: row.kind,
      title: row.title,
      instructions: row.instructions,
      subject: subjectRef(data, row.subjectId),
      teacher: personRef(data, row.teacherId),
      assignedOn: row.assignedOn,
      dueOn: row.dueOn,
      files: row.files,
    }));
}

/* ------------------------------------------------------------ Attendance */

const rulesFor = (data: Dataset, day: string): OwnAttendanceRules => {
  const policy = attendancePolicyOn(data, day > today() ? today() : day);
  const { lateCountsAsPresent, excused, targetPercent, minimumPercent } = policy.attendance!;
  return {
    lateCountsAsPresent,
    excused,
    targetPercent,
    minimumPercent,
    sample: policy.demonstration,
  };
};

export function attendanceFor(
  data: Dataset,
  studentId: string,
  range: { from: string; to: string; subjectId: string | null },
): OwnAttendance {
  const { basis, tally, records, subjectIds } = attendanceOfStudent(data, studentId, range);
  return {
    from: range.from,
    to: range.to,
    basis,
    tally,
    rules: rulesFor(data, range.to),
    subjects: subjectIds
      .map((id) => subjectRef(data, id))
      .sort((a, b) => a.name.en.localeCompare(b.name.en)),
    // The note of the teacher stays out, and so does everything about the register itself.
    records: records
      .map(({ facts, entry, counted }) => ({
        id: facts.id,
        date: facts.date,
        subject: subjectRef(data, facts.subjectId),
        period: facts.period,
        startsAt: facts.startsAt,
        endsAt: facts.endsAt,
        checkpoint: facts.checkpoint,
        status: entry.status,
        minutesLate: entry.minutesLate ?? null,
        leftAt: entry.leftAt ?? null,
        counted,
      }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.startsAt.localeCompare(a.startsAt)),
  };
}

/* ---------------------------------------------------------- Examinations */

/** The sessions one student sits, by the class list of the day. */
const sessionsFor = (data: Dataset, exam: ExamRow, studentId: string) =>
  [...(publishedSchedule(exam)?.sessions ?? [])].sort(bySessionTime).flatMap((item) => {
    for (const sectionId of item.sectionIds) {
      const seat = rosterOn(data, sectionId, item.date).find((row) => row.studentId === studentId);
      if (seat) return [{ item, sectionId, roll: seat.roll }];
    }
    return [];
  });

type OwnSitting = ReturnType<typeof sessionsFor>[number];

function sessionView(
  data: Dataset,
  exam: ExamRow,
  studentId: string,
  { item }: OwnSitting,
): OwnExamSession {
  const { sessionId, date, startsAt, endsAt, subject, components, rooms } = scheduleItem(
    data,
    exam,
    item,
  );
  const seat = data.seating
    .find((row) => row.examId === exam.id && row.sessionId === item.id)
    ?.published.at(-1)
    ?.seats.find((row) => row.studentId === studentId);
  return {
    sessionId,
    date,
    startsAt,
    endsAt,
    subject,
    components,
    rooms,
    seat: seat ? { room: roomRef(data, seat.roomId)!, row: seat.row, column: seat.column } : null,
  };
}

const entryOf = (data: Dataset, exam: ExamRow, studentId: string, own: readonly OwnSitting[]) =>
  cardEntry(data, exam, {
    studentId,
    roll: own[0]!.roll,
    sectionId: own[0]!.sectionId,
    sessions: own.map(({ item }) => item.id),
  });

const typeName = (data: Dataset, exam: ExamRow) =>
  data.examTypes.find((row) => row.id === exam.config.typeId)?.name ?? plain('—');

export function examsOf(data: Dataset, studentId: string): OwnExam[] {
  return data.exams
    .filter((exam) => isRunning(data, exam) && exam.schedules.length > 0)
    .flatMap((exam): OwnExam[] => {
      const own = sessionsFor(data, exam, studentId);
      if (own.length === 0) return [];
      const { version, publishedAt } = publishedSchedule(exam)!;
      const { blocked, card, outdated } = entryOf(data, exam, studentId, own);
      const [first, last] = [own[0]!.item, own.at(-1)!.item];
      return [
        {
          examId: exam.id,
          exam: exam.config.name,
          type: typeName(data, exam),
          startsOn: first.date,
          endsOn: last.date,
          scheduleVersion: version,
          publishedAt,
          over: Date.parse(`${last.date}T${last.endsAt}:00+06:00`) <= Date.parse(clock.now),
          // Why a card is held back is for a talk, not for a screen that others may see.
          admitCard: blocked
            ? 'ask_office'
            : !card
              ? 'not_ready'
              : outdated
                ? 'being_updated'
                : 'available',
          sessions: own.map((item) => sessionView(data, exam, studentId, item)),
        },
      ];
    })
    .sort((a, b) =>
      a.over === b.over
        ? a.over
          ? b.startsOn.localeCompare(a.startsOn)
          : a.startsOn.localeCompare(b.startsOn)
        : Number(a.over) - Number(b.over),
    );
}

/** The card in force, or nothing: not issued, out of date and held back all look the same. */
export function admitCardOf(
  data: Dataset,
  student: StudentRow,
  examId: unknown,
): OwnAdmitCard | undefined {
  const exam = data.exams.find((row) => row.id === examId && row.schedules.length > 0);
  const own = exam ? sessionsFor(data, exam, student.id) : [];
  if (!exam || own.length === 0) return undefined;
  const { blocked, card, outdated, section } = entryOf(data, exam, student.id, own);
  if (blocked || !card || outdated) return undefined;
  return {
    number: card.number,
    issue: card.issue,
    issuedAt: card.issuedAt,
    exam: exam.config.name,
    type: typeName(data, exam),
    studentName: studentName(data, student),
    institutionalId: memberOf(data, student).institutionalId,
    section: section.name,
    roll: own[0]!.roll,
    sessions: own.map((item) => sessionView(data, exam, student.id, item)),
  };
}

/* --------------------------------------------------------------- Support */

const taskOf = (
  data: Dataset,
  row: DisciplineCaseRow,
  task: CorrectiveTaskRow,
): OwnCorrectiveTask => ({
  id: task.id,
  state: taskState(data, row, task),
  level: task.level,
  instructions: task.instructions,
  assignedOn: task.assignedAt.slice(0, 10),
  dueOn: task.dueOn,
  reviewOn: reviewDayOf(task, reviewLessonOf(data, row, task).lesson),
});

const verified = {
  completed: 'task_completed',
  incomplete: 'task_incomplete',
  deferred: 'task_deferred',
} as const;

const stepsOf = (row: DisciplineCaseRow): OwnSupportStep[] =>
  [
    { on: row.incident.reportedAt, kind: 'recorded' as const },
    ...row.tasks.flatMap((task) => [
      { on: task.assignedAt, kind: 'task_assigned' as const },
      ...task.verifications.map(({ at, result }) => ({ on: at, kind: verified[result] })),
    ]),
    ...row.resolutions.flatMap(({ at, reopened }) => [
      { on: at, kind: 'resolved' as const },
      ...(reopened ? [{ on: reopened.at, kind: 'reopened' as const }] : []),
    ]),
  ]
    .sort((a, b) => Date.parse(a.on) - Date.parse(b.on))
    .map(({ on, kind }) => ({ on: on.slice(0, 10), kind }));

/**
 * The cases someone may know about. A student reads about their own. A guardian reads about those
 * the school wrote to them about or invited them to a meeting for, which is the rule of Phase 05.
 * What was recorded by mistake is nobody's history.
 */
export function casesFor(data: Dataset, session: Session, student: StudentRow) {
  const me = session.user.id;
  const self = memberOf(data, student).userId === me;
  return data.disciplineCases.filter(
    (row) =>
      row.studentId === student.id &&
      !(row.state === 'resolved' && row.resolutions.at(-1)?.outcome === 'recorded_in_error') &&
      (self ||
        row.contacts.some((item) => item.toIds.includes(me)) ||
        row.meetings.some((item) => item.invitedIds.includes(me))),
  );
}

export function supportOf(data: Dataset, session: Session, student: StudentRow): OwnSupport {
  const rows = casesFor(data, session, student);
  const { warnings } = rulesOn(data);
  const { level, name, endsOn } = warningOf(rows, data);
  const active = (row: DisciplineCaseRow) => warnings !== null && isActive(row, warnings);
  return {
    warning: { level, name, endsOn },
    cases: [...rows]
      .sort(
        (a, b) =>
          Number(active(b)) - Number(active(a)) ||
          b.incident.occurredOn.localeCompare(a.incident.occurredOn),
      )
      .map((row) => ({
        id: row.id,
        category: wordsOf(row).category,
        subject: row.incident.subjectId ? subjectRef(data, row.incident.subjectId) : null,
        occurredOn: row.incident.occurredOn,
        status: statusOf(data, row),
        level: row.level,
        tasks: row.tasks.map((task) => taskOf(data, row, task)).reverse(),
        history: stepsOf(row),
      })),
  };
}

/* ---------------------------------------------------------------- Report */

export function reportOf(
  data: Dataset,
  session: Session,
  student: StudentRow,
  period: ReportPeriod,
  on: string,
): OwnReport {
  const { weekStartsOn } = data.settings.preferences;
  const { from, to } = periodOf(period, on, weekStartsOn);
  const before = periodOf(period, addDays(from, -1), weekStartsOn);
  const inside = (day: string) => day >= from && day <= to;
  const now = attendanceOfStudent(data, student.id, { from, to, subjectId: null });
  const main = mainEnrollment(data, student.id);
  const homework = homeworkOf(data, student.id).filter((row) => inside(row.dueOn));
  const count = (mark: OwnHomework['mark']) => homework.filter((row) => row.mark === mark).length;
  const perSubject = now.subjectIds.map((id): { id: string; tally: AttendanceTally } => ({
    id,
    tally: attendanceOfStudent(data, student.id, { from, to, subjectId: id }).tally,
  }));
  return {
    student: {
      name: studentName(data, student),
      institutionalId: memberOf(data, student).institutionalId,
      section: main && sectionRef(data, main.sectionId).name,
      roll: main?.roll ?? null,
    },
    period,
    from,
    to,
    finished: to < today(),
    attendance: {
      basis: now.basis,
      tally: now.tally,
      previous: attendanceOfStudent(data, student.id, { ...before, subjectId: null }).tally,
      rules: rulesFor(data, to),
      subjects: perSubject
        .map(({ id, tally }) => ({ subject: subjectRef(data, id), tally }))
        .sort((a, b) => a.subject.name.en.localeCompare(b.subject.name.en)),
    },
    homework: {
      due: homework.length,
      done: count('done'),
      notDone: count('not_done'),
      excused: count('excused'),
      pending: count('pending'),
    },
    results: ownResults(data, student.id).filter((row) => inside(row.publishedAt.slice(0, 10))),
    tasks: casesFor(data, session, student).flatMap((row) =>
      row.tasks
        .map((task) => taskOf(data, row, task))
        .filter((task) => inside(task.assignedOn) || inside(task.dueOn)),
    ),
    achievements: student.achievements.filter(
      (row) => !row.withdrawnReason && inside(row.awardedOn),
    ),
  };
}

export const sectionOfStudent = (data: Dataset, studentId: string) => {
  const section = sectionNow(data, studentId);
  return section && sectionBy(data, section.id);
};
