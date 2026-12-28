import type { PunchDirection, StaffDayIssue, StaffDayStatus, Weekday } from '@/api/types';
import { addDays, minutesOf, weekdayOf } from '@/shared/school-time';

/**
 * How a working day is counted. Everything here is a pure function over minutes of school time
 * (Asia/Dhaka, which has no summer time), so the same punches always give the same answer.
 *
 * A workday carries the date its duty starts on. A duty that ends at or before the time it
 * starts ends on the next date, and still belongs to the first one.
 */
export interface DutyTimes {
  weekday: Weekday;
  startsAt: string;
  endsAt: string;
}

/** In minutes since 1970, school time. */
export interface Shift {
  start: number;
  end: number;
}

const minutesADay = 1440;
/** A punch this long before a duty already belongs to it. */
export const earlyArrival = 240;
/** On a day without a duty, somebody who came in counts as still at work for this long. */
const longestStay = 720;

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
export const minuteOf = (day: string, time: string) =>
  dayNumber(day) * minutesADay + minutesOf(time);
/** Reads "2026-11-17T10:42:00+06:00" as it stands: a time at the school. */
export const minuteAt = (moment: string) => minuteOf(moment.slice(0, 10), moment.slice(11, 16));
export const momentOf = (minute: number) =>
  new Date(minute * 60_000).toISOString().replace(/:\d\d\.\d{3}Z$/, ':00+06:00');

export const isOvernight = ({ startsAt, endsAt }: Pick<DutyTimes, 'startsAt' | 'endsAt'>) =>
  endsAt <= startsAt;

export function shiftOf(day: string, duty: Pick<DutyTimes, 'startsAt' | 'endsAt'>): Shift {
  const start = minuteOf(day, duty.startsAt);
  const end = minuteOf(isOvernight(duty) ? addDays(day, 1) : day, duty.endsAt);
  return { start, end };
}

/** Two duties of one week may not meet, also not over midnight or from Saturday to Sunday. */
export function dutiesClash(days: readonly DutyTimes[]) {
  const spans = days
    .map((duty) => {
      const start = duty.weekday * minutesADay + minutesOf(duty.startsAt);
      const length = minutesOf(duty.endsAt) - minutesOf(duty.startsAt);
      return { start, end: start + (length <= 0 ? length + minutesADay : length) };
    })
    .sort((a, b) => a.start - b.start);
  return spans.some((span, index) => {
    const next = spans[index + 1];
    const nextStart = next ? next.start : spans[0]!.start + 7 * minutesADay;
    return spans.length > 1 && span.end > nextStart;
  });
}

export const dutyFor = <T extends DutyTimes>(days: readonly T[], day: string) =>
  days.find((duty) => duty.weekday === weekdayOf(day));

/** Where a workday begins. Before it, a punch still belongs to the workday before. */
export function windowStart(day: string, shiftOn: (day: string) => Shift | null) {
  const shift = shiftOn(day);
  const before = shiftOn(addDays(day, -1));
  if (!shift) {
    const midnight = minuteOf(day, '00:00');
    return before ? Math.max(midnight, before.end + earlyArrival) : midnight;
  }
  // Between two duties close together, the free time is shared by halves.
  const free = before ? Math.floor((shift.start - before.end) / 2) : earlyArrival;
  return shift.start - Math.min(earlyArrival, Math.max(0, free));
}

export function workdayOf(minute: number, shiftOn: (day: string) => Shift | null) {
  const date = momentOf(minute).slice(0, 10);
  for (const day of [addDays(date, 1), date, addDays(date, -1)]) {
    if (windowStart(day, shiftOn) <= minute) return day;
  }
  return addDays(date, -1);
}

export interface Punch {
  id: string;
  minute: number;
  direction: PunchDirection | null;
}

export interface Paired<T extends Punch> {
  punches: (T & { direction: PunchDirection; inferred: boolean })[];
  pairs: { from: number; to: number }[];
  /** An arrival that is still waiting for its departure. */
  open: number | null;
  issues: StaffDayIssue[];
}

/**
 * Puts arrivals and departures together. Hours come from an arrival with the departure right
 * after it and from nothing else: a punch that is missing stays missing and is reported.
 */
export function pairPunches<T extends Punch>(all: readonly T[]): Paired<T> {
  const issues = new Set<StaffDayIssue>();
  const pairs: { from: number; to: number }[] = [];
  let open: number | null = null;
  const punches = [...all]
    .sort((a, b) => a.minute - b.minute)
    .map((punch) => {
      const direction = punch.direction ?? (open === null ? 'in' : 'out');
      if (!punch.direction) issues.add('direction_inferred');
      if (direction === 'in') {
        if (open !== null) issues.add('in_twice');
        open = punch.minute;
      } else if (open === null) issues.add('missing_in');
      else {
        pairs.push({ from: open, to: punch.minute });
        open = null;
      }
      return { ...punch, direction, inferred: !punch.direction };
    });
  return { punches, pairs, open, issues: [...issues] };
}

const broken: readonly StaffDayIssue[] = ['missing_in', 'missing_out', 'in_twice'];
export const isIncomplete = (issues: readonly StaffDayIssue[]) =>
  issues.some((issue) => broken.includes(issue));

interface DayFacts<T extends Punch> {
  shift: Shift | null;
  punches: readonly T[];
  onLeave: boolean;
  /** Before the school began to keep staff attendance here. */
  recorded: boolean;
  graceMinutes: number;
  now: number;
}

export function countDay<T extends Punch>(facts: DayFacts<T>) {
  const { shift, onLeave, recorded, graceMinutes, now } = facts;
  const paired = pairPunches(facts.punches);
  const { pairs, punches, open } = paired;
  const issues = [...paired.issues];
  const stillHere = open !== null && now < (shift ? shift.end + earlyArrival : open + longestStay);
  if (open !== null && !stillHere) issues.push('missing_out');
  const first = punches.find(({ direction }) => direction === 'in')?.minute ?? null;
  const last = open === null ? (pairs.at(-1)?.to ?? null) : null;
  const beyond = (minutes: number) => (minutes > graceMinutes ? minutes : 0);
  const lateMinutes = shift && first !== null ? beyond(first - shift.start) : 0;
  const earlyMinutes = shift && last !== null ? beyond(shift.end - last) : 0;

  const status = (): StaffDayStatus => {
    if (punches.length === 0) {
      if (!shift) return 'off';
      if (!recorded) return 'not_recorded';
      if (onLeave) return 'on_leave';
      return now < shift.end ? 'scheduled' : 'absent';
    }
    if (isIncomplete(issues)) return 'incomplete';
    if (stillHere) return 'working';
    return lateMinutes > 0 ? 'late' : 'present';
  };
  return {
    status: status(),
    punches,
    issues,
    firstIn: first,
    lastOut: last,
    workedMinutes: pairs.reduce((sum, { from, to }) => sum + to - from, 0),
    lateMinutes,
    earlyMinutes,
  };
}
