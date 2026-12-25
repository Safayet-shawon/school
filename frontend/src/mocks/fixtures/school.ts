import type { AttendanceReport, DashboardSummary, SchoolDay, ShiftFilter } from '@/api/types';

type LocalizedText = { en: string; bn: string };

/** The demo always runs at 10:42 on one Tuesday, so every review sees the same day. */
export const demoDate = '2026-11-17';
export const demoNow = `${demoDate}T10:42:00+06:00`;

const shiftDays = [
  ['2026-11-02', 0.931],
  ['2026-11-03', 0.938],
  ['2026-11-04', 0.935],
  ['2026-11-05', 0.929],
  ['2026-11-08', 0.917],
  ['2026-11-09', 0.934],
  ['2026-11-10', 0.941],
  ['2026-11-11', 0.937],
  ['2026-11-12', 0.942],
  ['2026-11-15', 0.886],
  ['2026-11-16', 0.921],
] as const;

interface ClassRow {
  id: string;
  name: LocalizedText;
  morning: [enrolled: number, present: number];
  day: [enrolled: number, present: number];
}

const classRows: readonly ClassRow[] = [
  { id: 'c6', name: { en: 'Class 6', bn: 'ষষ্ঠ শ্রেণি' }, morning: [412, 394], day: [408, 386] },
  { id: 'c7', name: { en: 'Class 7', bn: 'সপ্তম শ্রেণি' }, morning: [398, 377], day: [402, 379] },
  { id: 'c8', name: { en: 'Class 8', bn: 'অষ্টম শ্রেণি' }, morning: [386, 358], day: [391, 366] },
  { id: 'c9', name: { en: 'Class 9', bn: 'নবম শ্রেণি' }, morning: [374, 351], day: [380, 352] },
  { id: 'c10', name: { en: 'Class 10', bn: 'দশম শ্রেণি' }, morning: [361, 318], day: [355, 317] },
  { id: 'c11', name: { en: 'Class 11', bn: 'একাদশ শ্রেণি' }, morning: [352, 335], day: [348, 329] },
  { id: 'c12', name: { en: 'Class 12', bn: 'দ্বাদশ শ্রেণি' }, morning: [363, 341], day: [354, 334] },
];

/** The sample schools are smaller, which shows that data is separate per institution. */
const scaleBySchool: Record<string, number> = { rajarbag: 1, shapla: 0.24, meghna: 0.41 };

function scaled(value: number, slug: string) {
  return Math.round(value * (scaleBySchool[slug] ?? 1));
}

export function attendanceReport(slug: string, shift: ShiftFilter): AttendanceReport {
  const pick = (row: ClassRow, index: 0 | 1) => {
    if (shift === 'morning') return scaled(row.morning[index], slug);
    if (shift === 'day') return scaled(row.day[index], slug);
    return scaled(row.morning[index], slug) + scaled(row.day[index], slug);
  };
  const classes = classRows.map((row) => ({
    id: row.id,
    name: row.name,
    enrolled: pick(row, 0),
    present: pick(row, 1),
  }));
  const enrolled = classes.reduce((sum, row) => sum + row.enrolled, 0);
  const present = classes.reduce((sum, row) => sum + row.present, 0);
  const drift = shift === 'morning' ? 0.004 : shift === 'day' ? -0.004 : 0;
  return {
    target: 0.92,
    classes,
    days: [
      ...shiftDays.map(([date, rate]) => ({
        date,
        enrolled,
        present: Math.round(enrolled * (rate + drift)),
      })),
      { date: demoDate, enrolled, present },
    ],
  };
}

export function dashboardSummary(
  slug: string,
  approvals: DashboardSummary['approvals'],
): DashboardSummary {
  const report = attendanceReport(slug, 'all');
  const today = report.days.at(-1)!;
  const yesterday = report.days.at(-2)!;
  const rate = today.present / today.enrolled;
  const girls = Math.round(today.enrolled * 0.472);
  const headcount = (present: number, late: number, onLeave: number, absent: number) => {
    const counts = {
      present: scaled(present, slug),
      late: scaled(late, slug),
      onLeave: scaled(onLeave, slug),
      absent: scaled(absent, slug),
    };
    return { ...counts, total: counts.present + counts.late + counts.onLeave + counts.absent };
  };
  return {
    asOf: demoNow,
    students: {
      enrolled: today.enrolled,
      joinedThisMonth: scaled(18, slug),
      girls,
      boys: today.enrolled - girls,
    },
    attendance: {
      present: today.present,
      rate,
      rateChange: Math.round((rate - yesterday.present / yesterday.enrolled) * 1000) / 10,
    },
    staff: { teaching: headcount(171, 6, 7, 2), support: headcount(58, 3, 2, 1) },
    approvals,
  };
}

const at = (time: string) => `${demoDate}T${time}:00+06:00`;

const bengaliDigits = '০১২৩৪৫৬৭৮৯';
const toBengali = (value: number) =>
  String(value).replace(/\d/g, (digit) => bengaliDigits[Number(digit)]!);

const lesson = (index: number, from: string, to: string) => ({
  id: `p${index}`,
  kind: 'lesson' as const,
  label: { en: `Period ${index}`, bn: `${toBengali(index)} নং পিরিয়ড` },
  startsAt: at(from),
  endsAt: at(to),
});

export function schoolDay(slug: string): SchoolDay {
  const lessonsScheduled = scaled(64, slug);
  return {
    now: demoNow,
    periods: [
      {
        id: 'assembly',
        kind: 'assembly',
        label: { en: 'Assembly', bn: 'সমাবেশ' },
        startsAt: at('08:00'),
        endsAt: at('08:15'),
      },
      lesson(1, '08:15', '08:55'),
      lesson(2, '08:55', '09:35'),
      lesson(3, '09:35', '10:15'),
      lesson(4, '10:15', '10:55'),
      {
        id: 'break',
        kind: 'break',
        label: { en: 'Tiffin break', bn: 'টিফিন বিরতি' },
        startsAt: at('10:55'),
        endsAt: at('11:25'),
      },
      lesson(5, '11:25', '12:05'),
      lesson(6, '12:05', '12:45'),
      lesson(7, '12:45', '13:25'),
    ],
    lessonsScheduled,
    lessonsRunning: lessonsScheduled - 3,
    uncovered: [
      {
        id: 'l1',
        className: { en: 'Class 8, Section C', bn: 'অষ্টম শ্রেণি, শাখা গ' },
        subject: { en: 'English', bn: 'ইংরেজি' },
        room: '304',
        absentTeacher: { en: 'Shamima Nasrin', bn: 'শামীমা নাসরিন' },
      },
      {
        id: 'l2',
        className: { en: 'Class 10, Section A', bn: 'দশম শ্রেণি, শাখা ক' },
        subject: { en: 'Physics', bn: 'পদার্থবিজ্ঞান' },
        room: '412',
        absentTeacher: { en: 'Delwar Hossain', bn: 'দেলোয়ার হোসেন' },
      },
      {
        id: 'l3',
        className: { en: 'Class 6, Section D', bn: 'ষষ্ঠ শ্রেণি, শাখা ঘ' },
        subject: { en: 'Bangla', bn: 'বাংলা' },
        room: '108',
        absentTeacher: { en: 'Kaniz Fatema', bn: 'কানিজ ফাতেমা' },
      },
    ],
    availableTeachers: [
      {
        id: 't1',
        name: { en: 'Nasrin Jahan', bn: 'নাসরিন জাহান' },
        detail: { en: 'Mathematics, free until 11:25', bn: 'গণিত, ১১:২৫ পর্যন্ত ফাঁকা' },
      },
      {
        id: 't2',
        name: { en: 'Golam Mostafa', bn: 'গোলাম মোস্তফা' },
        detail: { en: 'Physics, free until 12:05', bn: 'পদার্থবিজ্ঞান, ১২:০৫ পর্যন্ত ফাঁকা' },
      },
      {
        id: 't3',
        name: { en: 'Sadia Afrin', bn: 'সাদিয়া আফরিন' },
        detail: { en: 'English, free until 11:25', bn: 'ইংরেজি, ১১:২৫ পর্যন্ত ফাঁকা' },
      },
      {
        id: 't4',
        name: { en: 'Habibur Rahman', bn: 'হাবিবুর রহমান' },
        detail: { en: 'Bangla, free all day', bn: 'বাংলা, সারাদিন ফাঁকা' },
      },
    ],
  };
}
