import { describe, expect, it } from 'vitest';
import {
  countDay,
  dutiesClash,
  minuteAt,
  minuteOf,
  momentOf,
  pairPunches,
  shiftOf,
  windowStart,
  workdayOf,
  type Punch,
} from '@/platform/staff/attendance';
import { daysOfBase, payOf, settlementOf, suggestedDeductions } from '@/platform/staff/payroll';

const day = '2026-11-16';
const at = (time: string, date = day) => minuteOf(date, time);
const punch = (time: string, direction: Punch['direction'], date = day): Punch => ({
  id: `${date} ${time}`,
  minute: at(time, date),
  direction,
});
const office = shiftOf(day, { startsAt: '09:00', endsAt: '17:00' });
const count = (punches: Punch[], more: object = {}) =>
  countDay({
    shift: office,
    punches,
    onLeave: false,
    recorded: true,
    graceMinutes: 10,
    now: at('23:00', '2026-11-18'),
    ...more,
  });

describe('time at the school', () => {
  it('goes to minutes and back without a time zone of the computer', () => {
    expect(momentOf(at('00:05'))).toBe('2026-11-16T00:05:00+06:00');
    expect(minuteAt('2026-11-16T23:59:30+06:00')).toBe(at('23:59'));
  });

  it('lets a duty that ends before it starts end on the next day', () => {
    const night = shiftOf(day, { startsAt: '20:00', endsAt: '06:00' });
    expect(night.end - night.start).toBe(600);
    expect(momentOf(night.end)).toBe('2026-11-17T06:00:00+06:00');
  });
});

describe('the workday of a punch', () => {
  const nights = (date: string) => shiftOf(date, { startsAt: '20:00', endsAt: '06:00' });
  const days = (date: string) => shiftOf(date, { startsAt: '09:00', endsAt: '17:00' });

  it('is the date the duty starts on, also after midnight', () => {
    expect(workdayOf(at('19:50'), nights)).toBe(day);
    expect(workdayOf(at('06:05', '2026-11-17'), nights)).toBe(day);
    expect(workdayOf(at('17:30', '2026-11-17'), nights)).toBe('2026-11-17');
  });

  it('starts four hours before the duty', () => {
    expect(windowStart(day, days)).toBe(at('05:00'));
    expect(workdayOf(at('04:59'), days)).toBe('2026-11-15');
    expect(workdayOf(at('05:00'), days)).toBe(day);
  });

  it('gives a free day its own punches, but not those of the night before', () => {
    const lastNight = (date: string) => (date === '2026-11-15' ? nights(date) : null);
    expect(workdayOf(at('06:10'), lastNight)).toBe('2026-11-15');
    expect(workdayOf(at('12:00'), lastNight)).toBe(day);
  });
});

describe('a week of duties', () => {
  const duty = (weekday: 0 | 1 | 6, startsAt: string, endsAt: string) => ({
    weekday,
    startsAt,
    endsAt,
  });
  it('may not meet over midnight or over the end of the week', () => {
    expect(dutiesClash([duty(0, '20:00', '06:00'), duty(1, '20:00', '06:00')])).toBe(false);
    expect(dutiesClash([duty(0, '20:00', '06:00'), duty(1, '05:00', '12:00')])).toBe(true);
    expect(dutiesClash([duty(6, '20:00', '06:00'), duty(0, '05:00', '12:00')])).toBe(true);
    expect(dutiesClash([duty(0, '09:00', '17:00')])).toBe(false);
  });
});

describe('hours', () => {
  it('come from an arrival and the departure after it', () => {
    const result = count([punch('08:55', 'in'), punch('17:05', 'out')]);
    expect(result).toMatchObject({ status: 'present', workedMinutes: 490, issues: [] });
  });

  it('leave out the time between two stays', () => {
    const result = count([
      punch('09:00', 'in'),
      punch('12:00', 'out'),
      punch('13:00', 'in'),
      punch('17:00', 'out'),
    ]);
    expect(result.workedMinutes).toBe(420);
  });

  it('do not depend on the order the punches arrived in', () => {
    const [first, last] = [punch('08:55', 'in'), punch('17:05', 'out')];
    expect(count([last, first])).toEqual(count([first, last]));
  });

  it('are never invented for a missing departure', () => {
    const result = count([punch('08:55', 'in')]);
    expect(result).toMatchObject({ status: 'incomplete', workedMinutes: 0, lastOut: null });
    expect(result.issues).toContain('missing_out');
  });

  it('are never invented for a missing arrival', () => {
    const result = count([punch('17:05', 'out')]);
    expect(result).toMatchObject({ status: 'incomplete', workedMinutes: 0, firstIn: null });
    expect(result.issues).toContain('missing_in');
  });

  it('do not span two arrivals in a row', () => {
    const result = count([punch('08:55', 'in'), punch('13:00', 'in'), punch('17:00', 'out')]);
    expect(result).toMatchObject({ status: 'incomplete', workedMinutes: 240 });
    expect(result.issues).toEqual(['in_twice']);
  });

  it('say when the direction was worked out and not reported', () => {
    const { punches, issues } = pairPunches([punch('08:55', null), punch('17:05', null)]);
    expect(punches.map((row) => [row.direction, row.inferred])).toEqual([
      ['in', true],
      ['out', true],
    ]);
    expect(issues).toEqual(['direction_inferred']);
  });
});

describe('the state of a day', () => {
  it('knows late and early only beyond the grace time', () => {
    const inTime = count([punch('09:10', 'in'), punch('16:50', 'out')]);
    expect(inTime).toMatchObject({ status: 'present', lateMinutes: 0, earlyMinutes: 0 });
    const late = count([punch('09:11', 'in'), punch('16:49', 'out')]);
    expect(late).toMatchObject({ status: 'late', lateMinutes: 11, earlyMinutes: 11 });
  });

  it('is absent only after the duty is over', () => {
    expect(count([], { now: at('16:59') }).status).toBe('scheduled');
    expect(count([], { now: at('17:00') }).status).toBe('absent');
  });

  it('is at work until four hours after the duty, and incomplete then', () => {
    const arrived = [punch('08:55', 'in')];
    expect(count(arrived, { now: at('20:59') }).status).toBe('working');
    expect(count(arrived, { now: at('21:00') }).status).toBe('incomplete');
  });

  it('is leave, a free day or not recorded, and never absence, when there is a reason', () => {
    expect(count([], { onLeave: true }).status).toBe('on_leave');
    expect(count([], { shift: null }).status).toBe('off');
    expect(count([], { recorded: false }).status).toBe('not_recorded');
  });
});

describe('pay in whole poisha', () => {
  it('rounds a day of salary once and by halves up', () => {
    expect(daysOfBase(100, 1, 30)).toBe(3);
    expect(daysOfBase(45, 1, 30)).toBe(2);
    expect(daysOfBase(3_000_000, 3, 30)).toBe(300_000);
  });

  it('suggests only what the policy names', () => {
    const month = { absentDays: 1, unpaidLeaveDays: 2, lateDays: 7 };
    const base = 3_000_000;
    const kinds = (latesPerDay: number | null) =>
      suggestedDeductions(base, month, { unpaidDayDivisor: 30, latesPerDay }).map((row) => [
        row.kind,
        row.days,
        row.amountMinor,
      ]);
    expect(kinds(null)).toEqual([
      ['absence', 1, 100_000],
      ['unpaid_leave', 2, 200_000],
    ]);
    expect(kinds(3)).toContainEqual(['late_arrivals', 2, 200_000]);
  });

  it('counts a suggestion only when it was applied', () => {
    const line = (decision: 'proposed' | 'applied' | 'waived') =>
      payOf({
        baseMinor: 1_000,
        allowances: [{ amountMinor: 500 }],
        withheld: [{ amountMinor: 100 }],
        attendanceDeductions: [{ amountMinor: 200, decision }],
        adjustments: [
          { kind: 'addition', amountMinor: 50 },
          { kind: 'deduction', amountMinor: 30 },
        ],
      });
    expect(line('proposed')).toMatchObject({ grossMinor: 1_550, netMinor: 1_420 });
    expect(line('waived').netMinor).toBe(1_420);
    const applied = line('applied');
    expect(applied).toMatchObject({ deductionMinor: 330, netMinor: 1_220, expenseMinor: 1_320 });
    expect(applied.expenseMinor).toBe(applied.netMinor + applied.withheldMinor);
  });

  it('is paid only when all of it is', () => {
    expect([0, 1, 99, 100].map((paid) => settlementOf(100, paid))).toEqual([
      'unpaid',
      'partly_paid',
      'partly_paid',
      'paid',
    ]);
  });
});
