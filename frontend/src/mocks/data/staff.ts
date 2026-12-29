import type {
  AuditResource,
  LocalizedText,
  PunchDirection,
  Session,
  StaffAddedPunch,
  StaffDay,
  StaffDayResult,
  StaffDutyDay,
  StaffHistoryLine,
  StaffMonthSummary,
  StaffRef,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import {
  countDay,
  dutyFor,
  isIncomplete,
  minuteAt,
  minuteOf,
  momentOf,
  shiftOf,
  windowStart,
  workdayOf,
} from '@/platform/staff/attendance';
import { addDays, daysBetween } from '@/shared/school-time';
import { clock, today } from '../clock';
import { nextId } from '../http';
import { audit } from './audit';
import { actorName } from './names';
import { calendarOn } from './schedule';
import type {
  EmploymentRow,
  HistoryRow,
  StaffCorrectionRow,
  StaffEventRow,
  StaffPolicyRow,
} from './staff-types';
import type { Dataset } from './types';

type MemberRow = Dataset['members'][number];

/** The first day this school keeps staff attendance here. Days before it are never judged. */
export const attendanceFrom = '2026-10-01';

/* ------------------------------------------------------------------ People */

const working: ReadonlySet<string> = new Set(['leadership', 'teacher', 'staff']);

/** Everybody with a membership who works here. There is no second register of staff. */
export const staffOf = (data: Dataset) =>
  data.members
    .filter((row) => working.has(row.category))
    .sort((a, b) => a.institutionalId.localeCompare(b.institutionalId));

export const staffBy = (data: Dataset, id: string | undefined) =>
  data.members.find((row) => row.id === id && working.has(row.category));

/** The reader's own record. A student or a guardian has none, whatever their session says. */
export const ownStaff = (data: Dataset, session: Session) =>
  can(session, 'staff.self')
    ? data.members.find((row) => row.userId === session.user.id && working.has(row.category))
    : undefined;

export const isOwn = (session: Session, member: Pick<MemberRow, 'userId'>) =>
  member.userId === session.user.id;

export const staffRef = (data: Dataset, member: MemberRow): StaffRef => ({
  id: member.id,
  name: data.people[member.userId]!.name,
  employeeId: member.institutionalId,
  title: member.title,
  department: member.department,
});

export const refById = (data: Dataset, id: string) => staffRef(data, staffBy(data, id)!);

export const employmentOf = (data: Dataset, memberId: string) =>
  data.employments.find((row) => row.memberId === memberId);

/** Finds the row, or starts one. Only for requests that go on to change something. */
export function employmentFor(data: Dataset, memberId: string): EmploymentRow {
  const known = employmentOf(data, memberId);
  if (known) return known;
  const row: EmploymentRow = {
    memberId,
    version: 0,
    type: null,
    status: null,
    joinedOn: null,
    endedOn: null,
    contacts: { phone: '', email: '', address: '', emergencyName: '', emergencyPhone: '' },
    history: [],
  };
  data.employments.push(row);
  return row;
}

/** Both the membership and the employment count, so a change of either is noticed. */
export const employeeVersion = (data: Dataset, member: MemberRow) =>
  member.version + (employmentOf(data, member.id)?.version ?? 0);

export const employmentTouched = (data: Dataset, memberId: string, line: HistoryRow) => {
  const row = employmentFor(data, memberId);
  row.version += 1;
  row.history.push(line);
};

export const worksOn = (row: EmploymentRow | undefined, day: string) =>
  (!row?.joinedOn || row.joinedOn <= day) && (!row?.endedOn || day <= row.endedOn);

export const departmentsOf = (data: Dataset): LocalizedText[] => [
  ...new Map(staffOf(data).map((row) => [row.department.en, row.department])).values(),
];

export function aboutStaff(data: Dataset, member: MemberRow, q: string | null | undefined) {
  const wanted = q?.trim().toLowerCase() ?? '';
  const { name } = data.people[member.userId]!;
  return [name.en, name.bn, member.institutionalId, member.title.en, member.title.bn].some((word) =>
    word.toLowerCase().includes(wanted),
  );
}

/* ----------------------------------------------------------------- History */

export const historyLine = (
  session: Session,
  action: StaffHistoryLine['action'],
  note = '',
): HistoryRow => ({ action, at: clock.now, byId: session.user.id, note: note.trim() });

export const historyView = (data: Dataset, rows: readonly HistoryRow[]): StaffHistoryLine[] =>
  rows.map(({ byId, ...rest }) => ({ ...rest, by: actorName(data, byId) })).reverse();

/** Notices never name a person or an amount: a phone lying open shows them to anybody. */
export function tellStaff(
  data: Dataset,
  title: LocalizedText,
  to: Dataset['notifications'][number]['to'],
  target: Dataset['notifications'][number]['target'],
) {
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'staff',
    title,
    at: clock.now,
    target,
    to,
  });
}

/** The history of the school says who did what to whose record. It never says an amount. */
export const auditStaff = (
  data: Dataset,
  session: Session,
  action: Parameters<typeof audit>[2]['action'],
  resource: AuditResource,
  row: { id: string },
  name: LocalizedText,
  more: Pick<Parameters<typeof audit>[2], 'changes' | 'reason'> = {},
) => audit(data, session, { action, resource, resourceId: row.id, resourceName: name, ...more });

/* ------------------------------------------------------------------- Rules */

export const rulesFor = (data: Dataset, day = today()): StaffPolicyRow =>
  data.staffPolicies.filter((row) => row.from <= day).at(-1) ?? data.staffPolicies[0]!;

export const scheduleOn = (data: Dataset, memberId: string, day: string) =>
  data.staffSchedules.filter((row) => row.memberId === memberId && row.from <= day).at(-1) ?? null;

/** The duty of one person on one date. A holiday of the school closes it for everybody. */
export function dutyOn(data: Dataset, memberId: string, day: string) {
  const { events, open } = calendarOn(data, day);
  if (events.some(({ category }) => category === 'holiday' || category === 'closure')) {
    return { shift: null, closed: 'holiday' as const };
  }
  const duty = worksOn(employmentOf(data, memberId), day)
    ? dutyFor(scheduleOn(data, memberId, day)?.days ?? [], day)
    : undefined;
  if (duty) return { shift: shiftOf(day, duty), closed: null };
  return { shift: null, closed: open ? ('free' as const) : ('weekend' as const) };
}

const shiftView = (shift: ReturnType<typeof dutyOn>['shift']) =>
  shift && {
    startsAt: momentOf(shift.start),
    endsAt: momentOf(shift.end),
    overnight: momentOf(shift.start).slice(0, 10) !== momentOf(shift.end).slice(0, 10),
  };

export const leaveOn = (data: Dataset, memberId: string, day: string) =>
  data.staffLeaves.find(
    (row) =>
      row.memberId === memberId && row.status === 'approved' && row.from <= day && day <= row.to,
  );

export const leaveName = (data: Dataset, typeId: string) =>
  data.leaveTypes.find((row) => row.id === typeId)!.name;

/* ---------------------------------------------------------------- Devices */

export const schoolRefOf = (data: Dataset) => `SCH-${data.institution.toUpperCase()}`;
export const devicesOf = (data: Dataset) => [
  { id: `DEV-${data.institution.toUpperCase()}-GATE`, name: { en: 'Main gate', bn: 'প্রধান ফটক' } },
  {
    id: `DEV-${data.institution.toUpperCase()}-OFFICE`,
    name: { en: 'Office corridor', bn: 'অফিসের করিডোর' },
  },
];

const written =
  /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** A moment of a device in school time, or null when it is no moment at all. */
export function schoolMinute(value: string) {
  if (!written.test(value)) return null;
  const at = Date.parse(value);
  // JavaScript would read 31 February as a day in March.
  const day = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(at) || Number.isNaN(day.getTime())) return null;
  if (day.toISOString().slice(0, 10) !== value.slice(0, 10)) return null;
  return Math.floor(at / 60_000) + 360;
}

export const eventMember = (data: Dataset, row: Pick<StaffEventRow, 'employeeRef'>) =>
  staffOf(data).find((member) => member.institutionalId === row.employeeRef);

type Delivery = Pick<
  StaffEventRow,
  'eventId' | 'schoolRef' | 'deviceId' | 'employeeRef' | 'at' | 'sentAt' | 'direction'
>;

/**
 * What becomes of one delivery. The answer never changes the time a device wrote down: an event
 * is taken as it is, held for a person to look at, or refused and kept for the record.
 */
function judge(data: Dataset, event: Delivery, now: string): Partial<StaffEventRow> {
  const earlier = data.staffEvents.find(
    (row) => row.eventId === event.eventId && !['duplicate', 'conflicting'].includes(row.status),
  );
  if (earlier) {
    const same = (
      ['schoolRef', 'deviceId', 'employeeRef', 'at', 'sentAt', 'direction'] as const
    ).every((key) => earlier[key] === event[key]);
    return { status: same ? 'duplicate' : 'conflicting' };
  }
  if (event.schoolRef !== schoolRefOf(data)) return { status: 'wrong_school' };
  if (!devicesOf(data).some(({ id }) => id === event.deviceId)) return { status: 'unknown_device' };
  if (!eventMember(data, event)) return { status: 'unknown_employee' };
  const at = schoolMinute(event.at);
  const sentAt = schoolMinute(event.sentAt);
  if (at === null || sentAt === null || at > sentAt) return { status: 'invalid_time' };
  if (at < minuteOf(attendanceFrom, '00:00')) return { status: 'invalid_time' };
  const differenceMinutes = sentAt - minuteAt(now);
  if (Math.abs(differenceMinutes) > rulesFor(data, now.slice(0, 10)).clockDifferenceMinutes) {
    return { status: 'clock_difference', differenceMinutes };
  }
  const others = data.staffEvents.filter(
    (row) => row.status === 'accepted' && row.employeeRef === event.employeeRef,
  );
  const twice = others.some(
    (row) =>
      row.deviceId === event.deviceId &&
      row.direction === event.direction &&
      schoolMinute(row.at) === at,
  );
  if (twice) return { status: 'duplicate' };
  return { status: 'accepted', outOfOrder: others.some((row) => schoolMinute(row.at)! > at) };
}

/** The door a trusted device adapter would use. Today only the demonstration opens it. */
export function receiveEvent(
  data: Dataset,
  event: Delivery,
  { now = clock.now, id = '' } = {},
): StaffEventRow {
  const row: StaffEventRow = {
    id: id || nextId(data, 'evt'),
    ...event,
    receivedAt: now,
    outOfOrder: false,
    differenceMinutes: null,
    version: 1,
    status: 'accepted',
    decidedById: null,
    decidedAt: null,
    decisionNote: '',
    ...judge(data, event, now),
  };
  data.staffEvents.push(row);
  return row;
}

/* ------------------------------------------------------------- Attendance */

interface StaffPunchRow {
  id: string;
  minute: number;
  direction: PunchDirection | null;
  source: 'device' | 'correction';
  deviceId: string | null;
  outOfOrder: boolean;
}

/** What an approved correction, or one that is being looked at, changes about a day. */
type DayChange = Pick<StaffCorrectionRow, 'id' | 'memberId' | 'date' | 'additions' | 'ignored'>;

export const addedMinute = (date: string, { time, nextDay }: StaffAddedPunch) =>
  minuteOf(nextDay ? addDays(date, 1) : date, time);

/**
 * All punches, sorted into workdays once for a whole request. Raw events are only read here:
 * corrections stand beside them and say which one is left out.
 */
export function attendanceBook(data: Dataset) {
  const byRef = Map.groupBy(
    data.staffEvents.filter((row) => row.status === 'accepted'),
    (row) => row.employeeRef,
  );
  const approved = data.staffCorrections.filter((row) => row.status === 'approved');
  const devices = devicesOf(data);
  const now = minuteAt(clock.now);
  const sorted = new Map<string, Map<string, StaffPunchRow[]>>();
  const duties = new Map<string, ReturnType<typeof dutyOn>>();

  const duty = (memberId: string, day: string) => {
    const key = `${memberId} ${day}`;
    let found = duties.get(key);
    if (!found) duties.set(key, (found = dutyOn(data, memberId, day)));
    return found;
  };
  const shiftOn = (memberId: string) => (day: string) => duty(memberId, day).shift;

  function daysOf(member: MemberRow) {
    let days = sorted.get(member.id);
    if (!days) {
      days = Map.groupBy(
        (byRef.get(member.institutionalId) ?? []).map((row) => ({
          id: row.id,
          minute: schoolMinute(row.at)!,
          direction: row.direction,
          source: 'device' as const,
          deviceId: row.deviceId,
          outOfOrder: row.outOfOrder,
        })),
        (punch) => workdayOf(punch.minute, shiftOn(member.id)),
      );
      sorted.set(member.id, days);
    }
    return days;
  }

  function day(member: MemberRow, date: string, more?: DayChange): StaffDay {
    const { shift, closed } = duty(member.id, date);
    const changes: DayChange[] = [
      ...approved.filter((row) => row.memberId === member.id && row.date === date),
      ...(more ? [more] : []),
    ];
    const ignored = new Set(changes.flatMap((row) => row.ignored));
    const all: StaffPunchRow[] = [
      ...(daysOf(member).get(date) ?? []),
      ...changes.flatMap((row) =>
        row.additions.map((added, index) => ({
          id: `${row.id}.${index}`,
          minute: addedMinute(date, added),
          direction: added.direction,
          source: 'correction' as const,
          deviceId: null,
          outOfOrder: false,
        })),
      ),
    ];
    const counted = all.filter(({ id }) => !ignored.has(id));
    const leave = leaveOn(data, member.id, date);
    const result = countDay({
      shift,
      punches: counted,
      onLeave: Boolean(leave),
      recorded: date >= attendanceFrom,
      graceMinutes: rulesFor(data, date).graceMinutes,
      now,
    });
    const directions = new Map(result.punches.map((punch) => [punch.id, punch]));
    return {
      date,
      status: result.status,
      shift: shiftView(shift),
      closed,
      firstIn: result.firstIn === null ? null : momentOf(result.firstIn),
      lastOut: result.lastOut === null ? null : momentOf(result.lastOut),
      workedMinutes: result.workedMinutes,
      lateMinutes: result.lateMinutes,
      earlyMinutes: result.earlyMinutes,
      issues: [
        ...result.issues,
        ...(counted.some((punch) => punch.outOfOrder) ? (['out_of_order'] as const) : []),
        ...(changes.length > 0 ? (['corrected'] as const) : []),
      ],
      leave: leave ? leaveName(data, leave.typeId) : null,
      punches: all
        .sort((a, b) => a.minute - b.minute)
        .map((punch) => ({
          id: punch.id,
          at: momentOf(punch.minute),
          direction: directions.get(punch.id)?.direction ?? punch.direction ?? 'in',
          source: punch.source,
          device: devices.find(({ id }) => id === punch.deviceId)?.name ?? null,
          inferred: directions.get(punch.id)?.inferred ?? false,
          outOfOrder: punch.outOfOrder,
          ignored: ignored.has(punch.id),
        })),
      correctionWaiting: data.staffCorrections.some(
        (row) => row.memberId === member.id && row.date === date && row.status === 'pending',
      ),
    };
  }

  /** The days of a month that have come already. */
  function month(member: MemberRow, wanted: string) {
    const employment = employmentOf(data, member.id);
    const days = daysBetween(`${wanted}-01`, lastDayOf(wanted))
      .filter((date) => date <= today() && worksOn(employment, date))
      .map((date) => day(member, date));
    return { days, summary: summaryOf(data, member.id, wanted, days) };
  }

  /** From when to when a punch belongs to this workday. */
  const spanOf = (member: MemberRow, date: string) => ({
    from: windowStart(date, shiftOn(member.id)),
    to: windowStart(addDays(date, 1), shiftOn(member.id)),
  });

  return { day, month, duty, spanOf };
}
export type AttendanceBook = ReturnType<typeof attendanceBook>;

export const lastDayOf = (month: string) => {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return `${month}-${new Date(Date.UTC(year, number, 0)).getUTCDate()}`;
};

export const resultOfDay = ({
  status,
  firstIn,
  lastOut,
  workedMinutes,
}: StaffDay): StaffDayResult => ({ status, firstIn, lastOut, workedMinutes });

export const isBrokenDay = (day: StaffDay) => isIncomplete(day.issues);

function summaryOf(
  data: Dataset,
  memberId: string,
  month: string,
  days: readonly StaffDay[],
): StaffMonthSummary {
  const count = (test: (day: StaffDay) => boolean) => days.filter(test).length;
  const sum = (key: 'workedMinutes' | 'lateMinutes' | 'earlyMinutes') =>
    days.reduce((total, day) => total + day[key], 0);
  const away = days.filter(({ status }) => status === 'on_leave');
  const unpaid = away.filter(({ date }) => !leaveOn(data, memberId, date)!.paid).length;
  return {
    month,
    dutyDays: count(({ shift }) => shift !== null),
    presentDays: count(({ status }) => status === 'present' || status === 'late'),
    lateDays: count(({ status }) => status === 'late'),
    absentDays: count(({ status }) => status === 'absent'),
    paidLeaveDays: away.length - unpaid,
    unpaidLeaveDays: unpaid,
    incompleteDays: count(({ status }) => status === 'incomplete'),
    notRecordedDays: count(({ status }) => status === 'not_recorded'),
    workedMinutes: sum('workedMinutes'),
    lateMinutes: sum('lateMinutes'),
    earlyMinutes: sum('earlyMinutes'),
  };
}

export function upcomingDuties(data: Dataset, member: MemberRow, count: number): StaffDutyDay[] {
  return daysBetween(today(), addDays(today(), count - 1)).map((date) => {
    const { shift, closed } = dutyOn(data, member.id, date);
    const leave = leaveOn(data, member.id, date);
    return {
      date,
      shift: shiftView(shift),
      closed,
      leave: leave ? leaveName(data, leave.typeId) : null,
    };
  });
}

/* ------------------------------------------------------------------ Leave */

/** The days with a duty between two dates. Whoever has no schedule yet counts the school's days. */
export const leaveDays = (data: Dataset, memberId: string, from: string, to: string) =>
  daysBetween(from, to).filter((day) => {
    const { shift, closed } = dutyOn(data, memberId, day);
    return shift !== null || (closed === 'free' && !scheduleOn(data, memberId, day));
  }).length;

export function balancesFor(data: Dataset, memberId: string, year: string) {
  const own = data.staffLeaves.filter(
    (row) => row.memberId === memberId && row.from.startsWith(year),
  );
  return data.leaveTypes
    .filter((type) => type.status === 'active' || own.some((row) => row.typeId === type.id))
    .map((type) => {
      const days = (status: 'approved' | 'pending') =>
        own
          .filter((row) => row.typeId === type.id && row.status === status)
          .reduce((sum, row) => sum + row.days, 0);
      const takenDays = days('approved');
      const pendingDays = days('pending');
      return {
        type: { id: type.id, name: type.name },
        paid: type.paid,
        yearlyDays: type.yearlyDays,
        takenDays,
        pendingDays,
        remainingDays: type.yearlyDays === null ? null : type.yearlyDays - takenDays - pendingDays,
      };
    });
}
