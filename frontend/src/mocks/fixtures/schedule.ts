import type { LocalizedText, SchedulingSettings, TemplatePeriod, Weekday } from '@/api/types';
import { timesOverlap } from '@/shared/school-time';
import type { AcademicData, CoverRow, PlanningData, TimetableRow } from '../data/types';
import { personId, type PersonKey } from './people';
import { recordId } from './structure';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
const digits = '০১২৩৪৫৬৭৮৯';

const lesson = (number: number, startsAt: string, endsAt: string): TemplatePeriod => ({
  id: `p${number}`,
  kind: 'lesson',
  number,
  name: text(`Period ${number}`, `${digits[number]} নং পিরিয়ড`),
  startsAt,
  endsAt,
});
const pause = (
  id: string,
  kind: 'assembly' | 'break',
  name: LocalizedText,
  startsAt: string,
  endsAt: string,
): TemplatePeriod => ({ id, kind, number: null, name, startsAt, endsAt });
const assembly = text('Assembly', 'সমাবেশ');
const tiffin = text('Tiffin break', 'টিফিন বিরতি');

/** The morning of the overview page, so both show the same school day. */
const morning = [
  pause('assembly', 'assembly', assembly, '08:00', '08:15'),
  lesson(1, '08:15', '08:55'),
  lesson(2, '08:55', '09:35'),
  lesson(3, '09:35', '10:15'),
  lesson(4, '10:15', '10:55'),
  pause('break', 'break', tiffin, '10:55', '11:25'),
  lesson(5, '11:25', '12:05'),
  lesson(6, '12:05', '12:45'),
  lesson(7, '12:45', '13:25'),
];
const afternoon = [
  pause('assembly', 'assembly', assembly, '12:30', '12:40'),
  lesson(1, '12:40', '13:20'),
  lesson(2, '13:20', '14:00'),
  lesson(3, '14:00', '14:40'),
  pause('break', 'break', tiffin, '14:40', '15:10'),
  lesson(4, '15:10', '15:50'),
  lesson(5, '15:50', '16:30'),
  lesson(6, '16:30', '17:10'),
];

const firstDays: Weekday[] = [0, 1, 2, 3];
const lastDay: Weekday[] = [4];

/** Example values. The school replaces them, and until then they are marked as examples. */
const settings: SchedulingSettings = {
  version: 1,
  sample: true,
  requireReview: true,
  separateReviewer: false,
  maxLessonsPerDay: 6,
  maxLessonsInRow: 4,
  maxLessonsPerWeek: 28,
  examinationsPauseLessons: true,
};

/** Required lessons a week for each subject. Examples as well. */
const needs: Record<string, number> = {
  bangla: 4,
  english: 4,
  mathematics: 5,
  physics: 3,
  ict: 2,
  religion: 2,
  'global-studies': 2,
};

type Slot = { weekday: Weekday; period: number };

/** Lessons with a fixed place, so that the overview page and the routine tell the same story. */
const fixed: Record<string, [subject: string, weekday: Weekday, period: number][]> = {
  'c10-a': [['physics', 2, 4]],
  'c9-a': [['physics', 2, 6]],
  'c9-b': [['mathematics', 2, 5]],
  'c8-a': [['english', 2, 5]],
  'c8-b': [['english', 2, 4]],
  'c6-b': [['bangla', 2, 4]],
};
/** Who the overview page shows as free, and when. */
const free: Partial<Record<PersonKey, (slot: Slot) => boolean>> = {
  nasrin: ({ weekday, period }) => weekday === 2 && period === 4,
  sadia: ({ weekday, period }) => weekday === 2 && period === 4,
  golam: ({ weekday, period }) => weekday === 2 && (period === 4 || period === 5),
  habibur: ({ weekday }) => weekday === 2,
};

const running = ['c9-a', 'c9-b', 'c10-a', 'c8-a', 'c8-b', 'c6-b'];

const slots: Slot[] = [
  ...firstDays.flatMap((weekday) => [1, 2, 3, 4, 5, 6, 7].map((period) => ({ weekday, period }))),
  ...[1, 2, 3, 4, 5].map((period) => ({ weekday: 4 as Weekday, period })),
];

const at = (day: string) => `${day}T10:00:00+06:00`;

/**
 * Fills the week of a few sections from their subject plans. It walks through the
 * week in a fixed order and never places a teacher twice, so the result is the same
 * every time. A test checks it with the very rules a publication has to pass.
 */
function filledWeek(slug: string, academic: AcademicData) {
  const id = (key: string) => recordId(slug, key);
  const busy = new Set<string>();
  const keeps = new Map(
    Object.entries(free).map(([person, rule]) => [personId(slug, person as PersonKey), rule]),
  );
  const place = ({ weekday, period }: Slot) => `${weekday}-${period}`;
  const weeks = new Map<string, TimetableRow['entries']>();

  const plans = running.map((key) => {
    const section = academic.sections.find((row) => row.id === id(key))!;
    const courses = academic.mappings.flatMap((row) => {
      const teacherId = row.teachers.find((item) => item.sectionId === section.id)?.teacherId;
      const subject = row.subjectId.replace(`${slug}_`, '');
      return teacherId ? [{ subject, teacherId, left: needs[subject] ?? 0 }] : [];
    });
    return { key, section, courses, taken: new Map<string, string>() };
  });
  const put = (plan: (typeof plans)[number], subject: string, slot: Slot) => {
    const course = plan.courses.find((item) => item.subject === subject)!;
    course.left -= 1;
    busy.add(`${course.teacherId} ${place(slot)}`);
    plan.taken.set(place(slot), subject);
    const entries = weeks.get(plan.key) ?? [];
    entries.push({
      id: `${id(plan.key)}-${slot.weekday}-${slot.period}`,
      weekday: slot.weekday,
      periodId: `p${slot.period}`,
      subjectId: id(subject),
      teacherId: course.teacherId,
      roomId: plan.section.roomId,
    });
    weeks.set(plan.key, entries);
  };
  for (const plan of plans) {
    for (const [subject, weekday, period] of fixed[plan.key] ?? []) {
      put(plan, subject, { weekday, period });
    }
  }
  // Whole days first with one lesson of each subject, and a second one only when days run out.
  for (const most of [1, 2]) {
    for (const slot of slots) {
      for (const plan of plans) {
        if (plan.taken.has(place(slot))) continue;
        const today = [...plan.taken].filter(([key]) => key.startsWith(`${slot.weekday}-`));
        const course = plan.courses
          .filter(
            (item) =>
              item.left > 0 &&
              today.filter(([, subject]) => subject === item.subject).length < most &&
              !busy.has(`${item.teacherId} ${place(slot)}`) &&
              !keeps.get(item.teacherId)?.(slot),
          )
          .sort((a, b) => b.left - a.left)[0];
        if (course) put(plan, course.subject, slot);
      }
    }
  }
  for (const entries of weeks.values()) {
    entries.sort((a, b) => a.weekday - b.weekday || a.periodId.localeCompare(b.periodId));
  }
  return weeks;
}

/** Period templates, needs and settings at every school. Routines only at the launch school. */
export function scheduleSeeds(
  slug: string,
  academic: AcademicData,
): Omit<PlanningData, 'curriculums' | 'progress' | 'lessonPlans' | 'homework'> {
  const id = (key: string) => recordId(slug, key);
  const person = (key: PersonKey) => personId(slug, key);
  const template = (
    key: string,
    name: LocalizedText,
    year: string,
    shift: string,
    periods: TemplatePeriod[],
    short: number,
  ) => ({
    id: id(key),
    version: 1,
    status: 'active' as const,
    name,
    yearId: id(year),
    shiftId: id(shift),
    campusId: null,
    days: [
      { weekdays: firstDays, periods },
      { weekdays: lastDay, periods: periods.slice(0, short) },
    ],
  });

  const shared = {
    periodTemplates: [
      template(
        'periods-morning-2026',
        text('Morning periods', 'প্রভাতি শিফটের পিরিয়ড'),
        'year-2026',
        'morning',
        morning,
        7,
      ),
      template(
        'periods-day-2026',
        text('Day periods', 'দিবা শিফটের পিরিয়ড'),
        'year-2026',
        'day',
        afternoon,
        6,
      ),
    ],
    scheduling: settings,
    weeklyNeeds: academic.mappings.map((row) => ({
      mappingId: row.id,
      version: 1,
      requiredPeriods: needs[row.subjectId.replace(`${slug}_`, '')] ?? 0,
      recommendedPeriods: null,
    })),
  };
  if (slug !== 'rajarbag') return { ...shared, availability: [], timetables: [], covers: [] };

  const weeks = filledWeek(slug, academic);
  const [prepares, publishes] = [person('farhana'), person('mahbub')];
  const published = (
    key: string,
    revision: number,
    from: string,
    to: string | null,
    entries: TimetableRow['entries'],
    made: string,
  ): TimetableRow => ({
    id: `routine-${key}-${revision}`,
    version: 4,
    revision,
    status: 'published',
    sectionId: key,
    templateId: 'periods-morning-2026',
    entries,
    effectiveFrom: from,
    effectiveTo: to,
    updatedAt: at(made),
    changedById: prepares,
    events: [
      { at: at(made), actorId: prepares, action: 'created' },
      { at: at(made), actorId: publishes, action: 'reviewed' },
      { at: at(made), actorId: publishes, action: 'published' },
      ...(to ? [{ at: at('2026-06-24'), actorId: publishes, action: 'replaced' as const }] : []),
    ],
  });
  const c9b = weeks.get('c9-b')!;
  const physics = weeks.get('c9-a')!.find((entry) => entry.subjectId === 'physics')!;
  const draft: TimetableRow = {
    id: 'routine-c11-a-1',
    version: 2,
    revision: 1,
    status: 'draft',
    sectionId: 'c11-a',
    templateId: 'periods-morning-2026',
    // The physics teacher is already in Class 9 at this time. Someone still has to correct it.
    entries: [
      { ...physics, id: 'c11-a-1', roomId: 'room-501' },
      { ...physics, id: 'c11-a-2', weekday: 4, periodId: 'p5', roomId: 'room-501' },
    ],
    effectiveFrom: null,
    effectiveTo: null,
    updatedAt: at('2026-11-15'),
    changedById: prepares,
    events: [{ at: at('2026-11-15'), actorId: prepares, action: 'created' }],
  };
  const timetables: TimetableRow[] = [
    ...running
      .filter((key) => key !== 'c9-b')
      .map((key) => published(key, 1, '2026-01-04', null, weeks.get(key)!, '2025-12-28')),
    // Global Studies was added in July. The first half of the year still shows how it was.
    published(
      'c9-b',
      1,
      '2026-01-04',
      '2026-06-30',
      c9b
        .filter((entry) => entry.subjectId !== 'global-studies')
        .map((entry) => ({ ...entry, id: `${entry.id}-a` })),
      '2025-12-28',
    ),
    published('c9-b', 2, '2026-07-01', null, c9b, '2026-06-24'),
    draft,
  ];

  /** The first lesson of a section on a weekday, and someone who has none at that time. */
  const cover = (
    key: string,
    row: Pick<CoverRow, 'date' | 'reason'> & Partial<CoverRow>,
    sectionKey: string,
    weekday: Weekday,
    choices: PersonKey[],
  ): CoverRow => {
    const entry = weeks.get(sectionKey)!.find((item) => item.weekday === weekday)!;
    const period = morning.find((item) => item.id === entry.periodId)!;
    const taken = [...weeks.values()].flat().filter((item) => {
      const other = morning.find((slot) => slot.id === item.periodId)!;
      return item.weekday === weekday && timesOverlap(other, period);
    });
    const teacherId = choices
      .map(person)
      .find((choice) => taken.every((item) => item.teacherId !== choice))!;
    return {
      id: key,
      version: 1,
      status: 'assigned',
      sectionId: sectionKey,
      subjectId: entry.subjectId,
      roomId: entry.roomId,
      startsAt: period.startsAt,
      endsAt: period.endsAt,
      regularTeacherId: entry.teacherId!,
      teacherId,
      assignedById: prepares,
      assignedAt: at('2026-11-16'),
      ...row,
    };
  };
  const anyone: PersonKey[] = ['shamima', 'kaniz', 'golam', 'delwar', 'habibur', 'sadia', 'nasrin'];

  return {
    ...shared,
    availability: [
      {
        id: 'limit-1',
        kind: 'teacher',
        recordId: person('delwar'),
        weekday: 4,
        startsAt: '12:00',
        endsAt: '17:30',
        strength: 'blocked',
        reason: 'Weekly training outside the school',
      },
      {
        id: 'limit-2',
        kind: 'room',
        recordId: 'room-com-lab',
        weekday: 0,
        startsAt: '08:00',
        endsAt: '10:15',
        strength: 'blocked',
        reason: 'Maintenance of the computers',
      },
    ],
    timetables,
    covers: [
      cover('cover-2', { date: '2026-11-19', reason: 'Attending a workshop' }, 'c9-a', 4, anyone),
      cover(
        'cover-1',
        {
          date: '2026-11-11',
          reason: 'Medical appointment',
          version: 2,
          status: 'cancelled',
          assignedAt: at('2026-11-10'),
          cancelledById: prepares,
          cancelledAt: '2026-11-10T14:30:00+06:00',
          cancelReason: 'The appointment moved to the afternoon',
        },
        'c10-a',
        3,
        anyone,
      ),
    ],
  };
}
