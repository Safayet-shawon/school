import type {
  AttendanceSummary,
  AttendanceTally,
  DailyAttendance,
  Session,
  StudentAttendance,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { daysBetween } from '@/shared/school-time';
import { clock, today } from '../clock';
import { addMark, basisOf, emptySum, tallyOf, type Sum } from '../rules/attendance';
import {
  attendancePolicyOn,
  factsOn,
  isOverdue,
  plannedFor,
  policyOf,
  registerSummary,
  rosterOn,
  studentRef,
  valueOf,
  type LessonFacts,
} from './registers';
import {
  calendarOn,
  eventView,
  reachesCourse,
  sectionBy,
  sectionRef,
  subjectRef,
} from './schedule';
import type { Dataset } from './types';

interface Wanted {
  sectionId: string;
  subjectId: string | null;
  from: string;
  to: string;
}

/**
 * Which registers a percentage is made of. For a section it is the official one of each date,
 * and the second time of the day only when the policy counts sessions. Two registers of one
 * date are then two sessions, still of one school day. For a subject it is every register of its
 * own lessons.
 */
function counts(data: Dataset, facts: LessonFacts, subjectId: string | null) {
  if (subjectId) return facts.subjectId === subjectId;
  if (facts.official) return true;
  return policyOf(data, facts).attendance!.countBy === 'session' && facts.checkpoint !== 'lesson';
}

const factsBetween = (data: Dataset, { sectionId, from, to }: Omit<Wanted, 'subjectId'>) =>
  daysBetween(from, to > today() ? today() : to).flatMap((day) =>
    factsOn(data, day).filter((facts) => facts.sectionId === sectionId),
  );

const submitted = (facts: LessonFacts) => facts.row?.state === 'submitted';

/** The rules behind a range: those of its registers, or of its last day while it has none. */
const rulesOf = (data: Dataset, facts: readonly LessonFacts[], to: string) =>
  facts.length > 0
    ? facts.map((item) => policyOf(data, item).attendance!)
    : [attendancePolicyOn(data, to).attendance!];

const only = <T>(values: readonly T[]) => (new Set(values).size === 1 ? values[0]! : null);

function sumOf(data: Dataset, facts: readonly LessonFacts[], studentId?: string): Sum {
  const sum = emptySum();
  for (const item of facts) {
    const rules = policyOf(data, item).attendance!;
    for (const entry of item.row!.entries) {
      if (!studentId || entry.studentId === studentId) addMark(sum, entry, rules);
    }
  }
  return sum;
}

export function summaryOf(data: Dataset, wanted: Wanted): AttendanceSummary {
  const { sectionId, subjectId, from, to } = wanted;
  const all = factsBetween(data, wanted);
  const taken = all.filter((facts) => submitted(facts) && counts(data, facts, subjectId));
  const last = to > today() ? today() : to;
  const newest = attendancePolicyOn(data, last);
  const rules = rulesOf(data, taken, last);
  const now = new Map(rosterOn(data, sectionId, today()).map((row) => [row.studentId, row.roll]));
  const rolls = new Map(rosterOn(data, sectionId, last).map((row) => [row.studentId, row.roll]));
  for (const { row } of taken) {
    for (const { studentId, roll } of row!.entries) {
      if (!rolls.has(studentId)) rolls.set(studentId, roll);
    }
  }
  /** Dates on which a student was at school, from the official register. */
  const atSchool = new Set(
    all.flatMap((facts) =>
      facts.official && submitted(facts)
        ? facts
            .row!.entries.filter(({ status }) => status === 'present' || status === 'late')
            .map(({ studentId }) => `${facts.date} ${studentId}`)
        : [],
    ),
  );
  const relevant = all.filter(
    (facts) => submitted(facts) && (!subjectId || facts.subjectId === subjectId),
  );
  return {
    section: sectionRef(data, sectionId),
    subject: subjectId ? subjectRef(data, subjectId) : null,
    from,
    to,
    basis: subjectId ? 'lesson' : basisOf(rules),
    lateCountsAsPresent: only(rules.map((item) => item.lateCountsAsPresent)),
    excused: only(rules.map((item) => item.excused)),
    targetPercent: newest.attendance!.targetPercent,
    minimumPercent: newest.attendance!.minimumPercent,
    sample: newest.demonstration,
    schoolDays: new Set(taken.map((facts) => facts.date)).size,
    pending: all.filter((facts) => counts(data, facts, subjectId) && isOverdue(data, facts)).length,
    tally: tallyOf(sumOf(data, taken)),
    days: taken.map((facts) => ({
      date: facts.date,
      sessionId: facts.id,
      checkpoint: facts.checkpoint,
      tally: tallyOf(sumOf(data, [facts])),
    })),
    students: [...rolls]
      .sort((a, b) => Number(now.has(b[0])) - Number(now.has(a[0])) || a[1] - b[1])
      .map(([studentId, roll]) => {
        const own = relevant.flatMap((facts) =>
          facts
            .row!.entries.filter((entry) => entry.studentId === studentId)
            .map((entry) => ({ facts, entry })),
        );
        return {
          student: studentRef(data, studentId, roll),
          active: now.has(studentId),
          tally: tallyOf(sumOf(data, taken, studentId)),
          earlyExits: own.filter(({ entry }) => entry.leftAt).length,
          missedLessons: own.filter(
            ({ facts, entry }) =>
              !facts.official &&
              entry.status === 'absent' &&
              atSchool.has(`${facts.date} ${studentId}`),
          ).length,
        };
      }),
  };
}

export function studentAttendance(
  data: Dataset,
  session: Session,
  wanted: Wanted,
  studentId: string,
): StudentAttendance | undefined {
  const { sectionId, subjectId, from, to } = wanted;
  const own = factsBetween(data, wanted).filter(
    (facts) =>
      submitted(facts) &&
      (!subjectId || facts.subjectId === subjectId) &&
      facts.row!.entries.some((entry) => entry.studentId === studentId),
  );
  const enrollment = data.enrollments
    .filter((row) => row.sectionId === sectionId && row.studentId === studentId)
    .at(-1);
  if (!enrollment) return undefined;
  const counted = own.filter((facts) => counts(data, facts, subjectId));
  return {
    student: studentRef(data, studentId, enrollment.roll),
    section: sectionRef(data, sectionId),
    from,
    to,
    basis: subjectId ? 'lesson' : basisOf(rulesOf(data, counted, to)),
    tally: tallyOf(sumOf(data, counted, studentId)),
    records: own
      .map((facts) => ({
        session: registerSummary(data, session, facts),
        value: valueOf(facts.row!.entries.find((entry) => entry.studentId === studentId)!),
        counted: counted.includes(facts),
      }))
      .reverse(),
  };
}

/**
 * The submitted registers one student stands in, whichever section that was then. Counted by the
 * same rules as the reports of the staff, so a family never reads another percentage.
 */
export function attendanceOfStudent(
  data: Dataset,
  studentId: string,
  { from, to, subjectId }: Omit<Wanted, 'sectionId'>,
) {
  const holds = ({ entries }: { entries: readonly { studentId: string }[] }) =>
    entries.some((entry) => entry.studentId === studentId);
  // Only days with a register of this student are looked up, so a long range stays quick.
  const days = [
    ...new Set(
      data.registers
        .filter((row) => row.state === 'submitted' && row.date >= from && row.date <= to)
        .filter(holds)
        .map((row) => row.date),
    ),
  ].sort();
  const own = days.flatMap((day) =>
    factsOn(data, day).filter((facts) => submitted(facts) && holds(facts.row!)),
  );
  const wanted = own.filter((facts) => !subjectId || facts.subjectId === subjectId);
  const counted = wanted.filter((facts) => counts(data, facts, subjectId));
  return {
    basis: subjectId ? ('lesson' as const) : basisOf(rulesOf(data, counted, to)),
    tally: tallyOf(sumOf(data, counted, studentId)),
    subjectIds: [...new Set(own.map((facts) => facts.subjectId))],
    records: wanted.map((facts) => ({
      facts,
      entry: facts.row!.entries.find((entry) => entry.studentId === studentId)!,
      counted: counted.includes(facts),
    })),
  };
}

/** How often someone was absent on the last official days, counted back from the newest. */
export function absentInARow(data: Dataset, sectionId: string, studentId: string, from: string) {
  const days = factsBetween(data, { sectionId, from, to: today() })
    .filter((facts) => facts.official && submitted(facts))
    .reverse();
  let count = 0;
  for (const facts of days) {
    const entry = facts.row!.entries.find((item) => item.studentId === studentId);
    if (entry?.status !== 'absent') break;
    count += 1;
  }
  return count;
}

const nothing = (tally: AttendanceTally) => tally.counted === 0 && tally.excused === 0;

/** One date across the part of the school someone reports about. */
export function dailyAttendance(data: Dataset, session: Session, day: string): DailyAttendance {
  const facts = factsOn(data, day);
  const calendar = calendarOn(data, day);
  const years = new Set(
    data.years.filter((row) => row.startsOn <= day && row.endsOn >= day).map((row) => row.id),
  );
  const seen = data.sections.filter(
    (row) =>
      years.has(row.yearId) &&
      (row.status === 'active' || facts.some((item) => item.sectionId === row.id && item.row)) &&
      reachesCourse(session, 'attendance.report', row),
  );
  const total = emptySum();
  const sections = seen.map((section) => {
    const own = facts.filter((item) => item.sectionId === section.id && !item.duplicate);
    const official = own.find((item) => item.official && !item.paused);
    const sum = official && submitted(official) ? sumOf(data, [official]) : emptySum();
    for (const key of Object.keys(total) as (keyof Sum)[]) total[key] += sum[key];
    const tally = tallyOf(sum);
    return {
      section: sectionRef(data, section.id),
      classId: section.classId,
      shiftId: section.shiftId,
      students: rosterOn(data, section.id, day).length,
      official: official ? registerSummary(data, session, official) : null,
      sessions: own
        .filter((item) => item !== official && (item.row || item.checkpoint !== 'lesson'))
        .map((item) => registerSummary(data, session, item)),
      tally: nothing(tally) ? null : tally,
    };
  });
  const expected = sections.filter((row) => row.official);
  return {
    date: day,
    open: calendar.open,
    events: calendar.events.map(eventView),
    sections: sections.sort((a, b) =>
      a.section.name.en.localeCompare(b.section.name.en, 'en', { numeric: true }),
    ),
    submitted: expected.filter((row) => row.official!.state === 'submitted').length,
    expected: expected.length,
    tally: tallyOf(total),
    targetPercent: attendancePolicyOn(data, day).attendance!.targetPercent,
  };
}

/** The first day of the month the school is in. */
export const monthStart = () => `${clock.now.slice(0, 8)}01`;

/** Whether someone may read the records of a section, or those of one subject in it. */
export function reachesSectionRecords(
  data: Dataset,
  session: Session,
  sectionId: string,
  subjectId: string | null,
) {
  const section = sectionBy(data, sectionId);
  if (!section) return false;
  if (reachesCourse(session, 'attendance.view', section)) return true;
  return (
    subjectId !== null &&
    (reachesCourse(session, 'attendance.view', section, subjectId) ||
      (can(session, 'attendance.view') && plannedFor(data, session, { sectionId, subjectId })))
  );
}
