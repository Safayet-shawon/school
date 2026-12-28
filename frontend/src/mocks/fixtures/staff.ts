import type { LocalizedText, PunchDirection } from '@/api/types';
import { momentOf } from '@/platform/staff/attendance';
import { payOf } from '@/platform/staff/payroll';
import { addDays, daysBetween } from '@/shared/school-time';
import { accountOf, nextDocument } from '../data/ledger';
import {
  accrualOf,
  issuesOf,
  payoutPosting,
  payrollNumber,
  postPayroll,
  workOut,
} from '../data/payroll';
import {
  attendanceBook,
  attendanceFrom,
  devicesOf,
  dutyOn,
  receiveEvent,
  resultOfDay,
  schoolRefOf,
  staffBy,
} from '../data/staff';
import type {
  HistoryRow,
  PayrollPayoutRow,
  PayrollRunRow,
  StaffData,
  StaffEventRow,
  StaffLeaveRow,
  StaffTaskRow,
} from '../data/staff-types';
import type { Dataset } from '../data/types';
import { demoNow } from './school';
import type { PersonKey } from './people';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
const taka = (amount: number) => amount * 100;
const at = (day: string, time = '10:00') => `${day}T${time}:00+06:00`;

export const noStaff = (): StaffData => ({
  employments: [],
  staffSchedules: [],
  staffTasks: [],
  staffEvents: [],
  staffCorrections: [],
  leaveTypes: [],
  staffLeaves: [],
  staffPolicies: [],
  payComponents: [],
  salaries: [],
  payrollRuns: [],
  payrollPayouts: [],
});

/** Duty from Sunday to Thursday. Roksana looks after the campus at night. */
const hours = {
  office: ['09:00', '17:00'],
  teacher: ['07:45', '14:30'],
  morning: ['07:00', '13:30'],
  day: ['10:00', '17:00'],
  night: ['20:00', '06:00'],
} as const;

/** Person, duty, joined on, and in taka: base, house rent, medical, provident fund. */
const staff: [
  PersonKey,
  keyof typeof hours,
  string,
  [base: number, house: number, medical: number, fund: number],
][] = [
  ['farhana', 'office', '2018-01-07', [32000, 13000, 3000, 1600]],
  ['kamrul', 'office', '2015-07-01', [17500, 6500, 2000, 875]],
  ['mahbub', 'office', '2016-01-03', [42000, 16000, 4000, 2100]],
  ['lutfor', 'day', '2014-03-02', [28000, 11000, 3000, 1400]],
  ['nurjahan', 'morning', '2013-01-06', [28000, 11000, 3000, 1400]],
  ['nasrin', 'teacher', '2017-01-08', [21000, 8500, 2500, 1050]],
  ['sadia', 'teacher', '2021-02-01', [18000, 7000, 2000, 900]],
  ['rafiq', 'office', '2012-06-10', [22000, 9000, 2500, 1100]],
  ['jahangir', 'office', '2016-09-04', [17500, 6500, 2000, 875]],
  ['selina', 'office', '2019-04-15', [13000, 5000, 2000, 650]],
  ['anis', 'office', '2018-10-01', [16500, 6500, 2000, 825]],
  ['roksana', 'night', '2020-01-05', [14500, 5500, 2000, 725]],
  ['golam', 'teacher', '2009-01-04', [21000, 8500, 2500, 1050]],
  ['delwar', 'teacher', '2013-07-07', [18500, 7500, 2000, 925]],
  ['habibur', 'teacher', '2019-01-06', [16500, 6500, 2000, 825]],
  ['shamima', 'teacher', '2016-01-10', [17000, 7000, 2000, 850]],
  ['kaniz', 'teacher', '2022-01-02', [15500, 6500, 2000, 775]],
];

/** Days on which somebody did not simply come and go. */
const stories: Partial<Record<PersonKey, Record<string, 'absent' | 'late' | 'no_out' | 'plain'>>> =
  {
    golam: { '2026-10-14': 'no_out', '2026-11-16': 'no_out' },
    habibur: { '2026-10-20': 'absent' },
    delwar: {
      '2026-10-06': 'late',
      '2026-10-12': 'late',
      '2026-10-15': 'late',
      '2026-10-27': 'late',
      '2026-11-03': 'late',
      '2026-11-10': 'late',
      '2026-11-17': 'late',
    },
    sadia: { '2026-10-21': 'absent', '2026-10-22': 'absent', '2026-11-12': 'no_out' },
    shamima: { '2026-10-26': 'absent', '2026-11-17': 'absent' },
    selina: { '2026-11-16': 'absent', '2026-11-17': 'absent' },
    kaniz: { '2026-11-04': 'no_out', '2026-11-05': 'plain' },
  };

export function addStaff(data: Dataset, person: (key: PersonKey) => string) {
  const slug = data.institution;
  const id = (kind: string, key: string) => `${kind}_${slug}_${key}`;
  const head = person('farhana');

  data.leaveTypes = (
    [
      ['casual', text('Casual leave', 'নৈমিত্তিক ছুটি'), true, 10],
      ['sick', text('Sick leave', 'অসুস্থতাজনিত ছুটি'), true, 14],
      ['maternity', text('Maternity leave', 'মাতৃত্বকালীন ছুটি'), true, 112],
      ['unpaid', text('Unpaid leave', 'অবৈতনিক ছুটি'), false, null],
    ] as const
  ).map(([key, name, paid, yearlyDays]) => ({
    id: id('lvt', key),
    version: 1,
    name,
    paid,
    yearlyDays,
    status: 'active',
  }));
  data.payComponents = (
    [
      ['house', text('House rent', 'বাড়ি ভাড়া'), 'allowance'],
      ['medical', text('Medical allowance', 'চিকিৎসা ভাতা'), 'allowance'],
      ['travel', text('Travel allowance', 'যাতায়াত ভাতা'), 'allowance'],
      ['fund', text('Provident fund', 'ভবিষ্য তহবিল'), 'deduction'],
    ] as const
  ).map(([key, name, kind]) => ({ id: id('pcm', key), version: 1, name, kind, status: 'active' }));
  data.staffPolicies = [
    {
      id: id('spl', 'first'),
      from: '2026-09-01',
      graceMinutes: 10,
      clockDifferenceMinutes: 10,
      correctionDays: 45,
      unpaidDayDivisor: 30,
      latesPerDay: null,
      reason: 'Example rules of the demonstration',
      byId: head,
      at: at('2026-09-01'),
    },
  ];
  // The other schools have the same rules and have not written down their staff yet.
  if (slug !== 'rajarbag') return;

  const member = (key: PersonKey) => `mbr_${slug}_${key}`;
  const codeOf = (key: PersonKey) => staffBy(data, member(key))!.institutionalId;
  const office = person('anis');

  for (const [index, [key, duty, joinedOn, [base, house, medical, fund]]] of staff.entries()) {
    const memberId = member(key);
    const [startsAt, endsAt] = hours[duty];
    const phone = `0170000${String(1100 + index)}`;
    data.employments.push({
      memberId,
      version: 1,
      type: key === 'kaniz' ? 'contract' : 'permanent',
      status: 'active',
      joinedOn,
      endedOn: null,
      contacts: {
        phone,
        email: `${key}@school.example`,
        address: 'Rajarbag, Dhaka',
        emergencyName: 'Family member',
        emergencyPhone: `0180000${String(1100 + index)}`,
      },
      history: [
        {
          action: 'created',
          at: at('2026-09-01'),
          byId: key === 'farhana' ? office : head,
          note: '',
        },
      ],
    });
    data.staffSchedules.push({
      id: id('sch', key),
      memberId,
      from: '2026-09-01',
      days: ([0, 1, 2, 3, 4] as const).map((weekday) => ({ weekday, startsAt, endsAt })),
      note: '',
      byId: key === 'anis' ? head : office,
      at: at('2026-09-01'),
    });
    data.salaries.push({
      id: id('sal', key),
      memberId,
      month: '2026-09',
      baseMinor: taka(base),
      lines: [
        { componentId: id('pcm', 'house'), amountMinor: taka(house) },
        { componentId: id('pcm', 'medical'), amountMinor: taka(medical) },
        { componentId: id('pcm', 'fund'), amountMinor: taka(fund) },
      ],
      reason: 'First salary written down here',
      byId: key === 'anis' ? head : office,
      at: at('2026-09-01', '11:00'),
    });
  }

  addLeave(data, person);
  addEvents(data, codeOf);
  addCorrections(data, person);
  addTasks(data, person);
  addSeptember(data, person);
}

function addLeave(data: Dataset, person: (key: PersonKey) => string) {
  const add = (
    key: PersonKey,
    kind: string,
    [from, to, days]: [string, string, number],
    asked: string,
    reason: string,
    status: StaffLeaveRow['status'],
    note = '',
  ) =>
    data.staffLeaves.push({
      id: `lvr_${data.institution}_${key}_${from}`,
      version: status === 'pending' ? 1 : 2,
      memberId: `mbr_${data.institution}_${key}`,
      typeId: `lvt_${data.institution}_${kind}`,
      paid: kind !== 'unpaid',
      from,
      to,
      days,
      reason,
      status,
      requestedById: person(key),
      requestedAt: at(asked),
      decidedById: status === 'pending' ? null : person('anis'),
      decidedAt: status === 'pending' ? null : at(asked, '15:00'),
      decisionNote: note,
    });
  add('sadia', 'sick', ['2026-10-21', '2026-10-22', 2], '2026-10-20', 'Fever', 'approved');
  add(
    'shamima',
    'unpaid',
    ['2026-10-26', '2026-10-26', 1],
    '2026-10-22',
    'Family matter in the village',
    'approved',
  );
  add(
    'delwar',
    'casual',
    ['2026-11-08', '2026-11-09', 2],
    '2026-11-04',
    'Personal work',
    'rejected',
    'Class tests are on these days',
  );
  add(
    'selina',
    'casual',
    ['2026-11-16', '2026-11-18', 3],
    '2026-11-10',
    'Wedding in the family',
    'approved',
  );
  add(
    'habibur',
    'casual',
    ['2026-11-23', '2026-11-24', 2],
    '2026-11-16',
    'To take my mother to a doctor',
    'pending',
  );
}

function addEvents(data: Dataset, codeOf: (key: PersonKey) => string) {
  const [gate, corridor] = devicesOf(data);
  const events: StaffEventRow[] = [];
  const now = Date.parse(demoNow) / 60_000 + 360;
  const punch = (
    key: PersonKey,
    day: string,
    minute: number,
    direction: PunchDirection,
    more: Partial<StaffEventRow> = {},
  ) => {
    if (minute > now) return;
    const moment = momentOf(minute);
    events.push({
      id: `evt_${data.institution}_${String(events.length + 1).padStart(4, '0')}`,
      eventId: `${codeOf(key)}-${day.replaceAll('-', '')}-${direction}`,
      schoolRef: schoolRefOf(data),
      deviceId: (key === 'jahangir' ? corridor : gate)!.id,
      employeeRef: codeOf(key),
      at: moment,
      sentAt: moment,
      direction,
      receivedAt: moment,
      outOfOrder: false,
      differenceMinutes: null,
      version: 1,
      status: 'accepted',
      decidedById: null,
      decidedAt: null,
      decisionNote: '',
      ...more,
    });
  };
  for (const day of daysBetween(attendanceFrom, demoNow.slice(0, 10))) {
    for (const [index, [key]] of staff.entries()) {
      const { shift } = dutyOn(data, `mbr_${data.institution}_${key}`, day);
      const story = stories[key]?.[day];
      if (!shift || story === 'absent') continue;
      // Always the same small differences, so the demonstration never looks different.
      const spread = (Number(day.slice(8)) * 7 + index * 5) % 17;
      const arrival = shift.start + (story === 'late' ? 16 + (spread % 9) : -3 - spread);
      const plain = story === 'plain' ? { direction: null } : {};
      if (key === 'habibur' && day === '2026-11-16') {
        // The clock of the device ran ahead, so the event waits for somebody to look at it.
        punch(key, day, arrival + 47, 'in', {
          receivedAt: momentOf(arrival),
          status: 'clock_difference',
          differenceMinutes: 47,
        });
      } else punch(key, day, arrival, 'in', plain);
      if (story !== 'no_out') punch(key, day, shift.end + 4 + spread, 'out', plain);
    }
  }
  data.staffEvents = events.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));

  // This morning the inbox got everything that can go wrong once.
  const today = demoNow.slice(0, 10);
  const deliver = (
    key: string,
    time: string,
    event: Partial<Parameters<typeof receiveEvent>[1]> & { eventId: string },
  ) => {
    const moment = at(today, time);
    receiveEvent(
      data,
      {
        schoolRef: schoolRefOf(data),
        deviceId: gate!.id,
        employeeRef: codeOf('nasrin'),
        at: moment,
        sentAt: moment,
        direction: 'in',
        ...event,
      },
      { now: moment, id: `evt_${data.institution}_${key}` },
    );
  };
  const known = (key: PersonKey) =>
    data.staffEvents.find((row) => row.employeeRef === codeOf(key) && row.at.startsWith(today))!;
  const same = ({ eventId, employeeRef, deviceId, at: moment }: StaffEventRow) => ({
    eventId,
    employeeRef,
    deviceId,
    at: moment,
    sentAt: moment,
  });
  deliver('late_delivery', '08:10', {
    eventId: `${codeOf('golam')}-20261116-out`,
    employeeRef: codeOf('golam'),
    at: at(addDays(today, -1), '14:36'),
    direction: 'out',
  });
  deliver('no_such_person', '08:20', { eventId: 'TCH-2999-20261117-in', employeeRef: 'TCH-2999' });
  deliver('no_such_device', '08:25', { eventId: 'LAB-0001', deviceId: 'DEV-RAJARBAG-LAB' });
  deliver('no_such_time', '08:30', { eventId: 'GATE-0412', at: '2026-11-31T08:02:00+06:00' });
  deliver('twice', '09:05', same(known('anis')));
  deliver('conflict', '09:10', { ...same(known('rafiq')), at: at(today, '08:15') });
}

function addCorrections(data: Dataset, person: (key: PersonKey) => string) {
  const ask = (key: PersonKey, date: string, time: string, asked: string, approved: boolean) => {
    const row = {
      id: `cor_${data.institution}_${key}_${date}`,
      version: approved ? 2 : 1,
      memberId: `mbr_${data.institution}_${key}`,
      date,
      additions: [{ time, nextDay: false, direction: 'out' as const }],
      ignored: [],
      reason: 'The device at the gate did not react when I left',
      status: approved ? ('approved' as const) : ('pending' as const),
      requestedById: person(key),
      requestedAt: at(asked),
      decidedById: approved ? person('anis') : null,
      decidedAt: approved ? at(asked, '13:00') : null,
      decisionNote: approved ? 'Seen by the gate keeper' : '',
    };
    const book = attendanceBook(data);
    const of = staffBy(data, row.memberId)!;
    data.staffCorrections.push({
      ...row,
      before: resultOfDay(book.day(of, date)),
      after: resultOfDay(book.day(of, date, row)),
    });
  };
  ask('kaniz', '2026-11-04', '14:35', '2026-11-05', true);
  ask('sadia', '2026-11-12', '14:40', '2026-11-15', false);
}

function addTasks(data: Dataset, person: (key: PersonKey) => string) {
  const add = (
    key: PersonKey,
    kind: StaffTaskRow['kind'],
    title: LocalizedText,
    [from, until]: [string, string | null],
    status: StaffTaskRow['status'],
  ) => {
    const byId = person(key === 'anis' ? 'farhana' : 'anis');
    const history: HistoryRow[] = [{ action: 'created', at: at(from), byId, note: '' }];
    if (status === 'done') {
      history.push({ action: 'completed', at: at(until!), byId: person(key), note: '' });
    }
    data.staffTasks.push({
      id: `tsk_${data.institution}_${data.staffTasks.length + 1}`,
      version: history.length,
      memberId: `mbr_${data.institution}_${key}`,
      kind,
      title,
      details: '',
      from,
      until,
      status,
      byId,
      at: at(from),
      history,
    });
  };
  const open: [string, null] = ['2026-10-01', null];
  add(
    'nasrin',
    'duty',
    text('Morning assembly, Sunday', 'রবিবারের প্রাতঃসমাবেশ'),
    open,
    'in_progress',
  );
  add(
    'habibur',
    'duty',
    text('Computer room supervision', 'কম্পিউটার কক্ষ তত্ত্বাবধান'),
    open,
    'in_progress',
  );
  add(
    'roksana',
    'duty',
    text('Night round of the campus', 'রাতে ক্যাম্পাস পরিদর্শন'),
    open,
    'in_progress',
  );
  add(
    'nasrin',
    'task',
    text('Seat plan for the annual examination', 'বার্ষিক পরীক্ষার আসন বিন্যাস'),
    ['2026-11-10', '2026-11-22'],
    'assigned',
  );
  add(
    'habibur',
    'task',
    text('List of broken computers', 'নষ্ট কম্পিউটারের তালিকা'),
    ['2026-11-01', '2026-11-12'],
    'assigned',
  );
  add(
    'golam',
    'task',
    text('Check the physics laboratory', 'পদার্থবিজ্ঞান পরীক্ষাগার পরিদর্শন'),
    ['2026-10-18', '2026-10-29'],
    'done',
  );
}

/** September is over: prepared, approved, published and paid, except for one half salary. */
function addSeptember(data: Dataset, person: (key: PersonKey) => string) {
  const month = '2026-09';
  const [officer, principal, cashier, head] = (
    ['anis', 'mahbub', 'jahangir', 'farhana'] as const
  ).map(person) as [string, string, string, string];
  const book = attendanceBook(data);
  const lines = data.employments.map((row) => workOut(data, row.memberId, month, book));
  const step = (action: HistoryRow['action'], day: string, byId: string): HistoryRow => ({
    action,
    at: at(day),
    byId,
    note: '',
  });
  const run: PayrollRunRow = {
    ...payrollNumber(data, at('2026-10-04')),
    version: 5,
    month,
    status: 'published',
    lines,
    contributorIds: [officer],
    preparedById: officer,
    preparedAt: at('2026-10-04'),
    approvedById: principal,
    approvedAt: at('2026-10-06'),
    publishedAt: at('2026-10-07'),
    snapshots: [
      {
        revision: 1,
        at: at('2026-10-06'),
        lines: lines.map((line) => ({ ...line, issues: issuesOf(data, month, line) })),
      },
    ],
    journalId: null,
    history: [
      step('created', '2026-10-04', officer),
      step('submitted', '2026-10-05', officer),
      step('approved', '2026-10-06', principal),
      step('published', '2026-10-07', officer),
      step('settled', '2026-10-07', cashier),
      step('settled', '2026-10-08', head),
    ],
  };
  const accrual = { at: at('2026-10-06'), byId: principal };
  run.journalId = postPayroll(data, accrualOf(data, run), accrual)!.id;
  data.payrollRuns.push(run);

  const pay = (day: string, byId: string, reference: string, own: boolean) => {
    const { id, number } = nextDocument(data, 'SPY', at(day));
    const payout: PayrollPayoutRow = {
      id,
      version: 1,
      number,
      runId: run.id,
      on: day,
      moneyAccountId: accountOf(data, '1010').id,
      reference,
      lines: lines
        .filter(({ memberId }) => memberId.endsWith('_jahangir') === own)
        .map((line) => {
          const { netMinor } = payOf(line);
          const half = line.memberId.endsWith('_roksana');
          return {
            memberId: line.memberId,
            amountMinor: half ? Math.floor(netMinor / 2) : netMinor,
          };
        }),
      byId,
      at: at(day),
      journalId: '',
      reversedById: null,
      reversedAt: null,
      reversalReason: '',
    };
    payout.journalId = postPayroll(data, payoutPosting(data, run, payout), {
      at: at(day),
      byId,
    })!.id;
    data.payrollPayouts.push(payout);
  };
  pay('2026-10-07', cashier, 'DEMO-BANK-0926-1', false);
  pay('2026-10-08', head, 'DEMO-BANK-0926-2', true);
}
