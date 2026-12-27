import type { AttendanceStatus } from '@/api/types';
import { daysBetween } from '@/shared/school-time';
import { approvedOf } from '../data/curriculum';
import {
  factsOn,
  isRequired,
  lessonOf,
  policyOf,
  rosterOn,
  valueOf,
  type LessonFacts,
} from '../data/registers';
import type {
  ClassroomRecordRow,
  Dataset,
  RegisterEntryRow,
  RegisterRow,
  TeachingData,
} from '../data/types';
import { demoDate, demoNow } from './school';

/** The first date with registers, the same one the sample policy names. */
const firstDay = '2026-11-01';
/** Before this the demo keeps no notes about single lessons. */
const firstRecord = '2026-11-10';

const at = (day: string, time: string) => `${day}T${time}:00+06:00`;

/**
 * How a class usually looks: most are there, a few are not. The same student and date always
 * give the same answer. The student and the first section's child with a guardian in the demo are
 * always present, so nobody signs in to find an absence that was never reported to them.
 */
function usual(
  key: string,
  day: string,
  index: number,
): Omit<RegisterEntryRow, 'studentId' | 'enrollmentId' | 'roll'> {
  const date = Number(day.slice(8));
  // One student who needs attention, away again since Sunday.
  if (key === 's133') {
    return { status: date >= 15 || date === 4 || date === 9 ? 'absent' : 'present' };
  }
  const roll = (index * 7 + date * 5) % 31;
  if (roll === 3) return { status: 'absent' };
  if (roll === 11) return { status: 'late', minutesLate: 12 + (index % 3) * 4 };
  if (roll === 23) return { status: 'excused', note: 'Told the school beforehand' };
  return { status: 'present' };
}

const shortKey = (studentId: string) => studentId.split('_').at(-1)!;

function entriesFor(data: Dataset, facts: LessonFacts): RegisterEntryRow[] {
  return rosterOn(data, facts.sectionId, facts.date).map(({ id, studentId, roll }) => {
    const key = shortKey(studentId);
    const always = key === 'tahmid' || key === 's001';
    const mark = always
      ? { status: 'present' as AttendanceStatus }
      : usual(key, facts.date, Number(key.slice(1)));
    // Late in the morning is not late again in a later lesson.
    const later = !facts.official && mark.status === 'late';
    return {
      studentId,
      enrollmentId: id,
      roll,
      ...(later ? { status: 'present' as const } : mark),
    };
  });
}

function registerFrom(data: Dataset, facts: LessonFacts): RegisterRow {
  const [begun, done] = [at(facts.date, facts.startsAt), at(facts.date, facts.endsAt)];
  const byId = facts.teacherId!;
  return {
    ...lessonOf(facts),
    version: 2,
    state: 'submitted',
    policyRevision: policyOf(data, facts).revision,
    entries: entriesFor(data, facts),
    savedById: byId,
    savedAt: done,
    submittedById: byId,
    submittedAt: done,
    submissionKey: `seed-${facts.id}`,
    submissionPrint: null,
    events: [
      { kind: 'started', at: begun, byId, reason: '', changes: [] },
      { kind: 'submitted', at: done, byId, reason: '', changes: [] },
    ],
  };
}

const taughtBySubject: Record<string, string> = {
  bangla: 'Read the set prose passage and answered the short questions.',
  english: 'Read a passage aloud and wrote a paragraph about it.',
  physics: 'Went through the worked examples and started the exercise.',
  religion: 'Discussed the lesson and answered questions.',
  'global-studies': 'Read the maps of the chapter and compared two regions.',
  ict: 'Practised on the computers in pairs.',
  mathematics: 'Worked through the exercises of the class test together.',
};

interface Topic {
  chapterId: string;
  topicIds: string[];
  taught: string;
}

/** The two sections whose syllabus the demo follows closely. */
const topics: Record<string, (day: string) => Topic> = {
  'c9-b mathematics': (day) =>
    day < '2026-11-12'
      ? {
          chapterId: 'chapter-mathematics-c9-measures',
          topicIds: ['topic-mathematics-c9-measures-1'],
          taught: 'Area of plane figures: triangles, parallelograms and circles.',
        }
      : {
          chapterId: 'chapter-mathematics-c9-measures',
          topicIds: ['topic-mathematics-c9-measures-2'],
          taught: 'Surface area of a cylinder. The volume comes next.',
        },
  'c9-a mathematics': () => ({
    chapterId: 'chapter-mathematics-c9-statistics',
    topicIds: ['topic-mathematics-c9-statistics-1'],
    taught: 'Sorted marks into a frequency table and drew the first bars.',
  }),
};

function recordFrom(data: Dataset, facts: LessonFacts): ClassroomRecordRow {
  const section = data.sections.find((row) => row.id === facts.sectionId)!;
  const topic = topics[`${facts.sectionId} ${facts.subjectId}`]?.(facts.date);
  const curriculum = topic && approvedOf(data, { ...section, subjectId: facts.subjectId });
  return {
    lessonId: facts.id,
    version: 1,
    date: facts.date,
    startsAt: facts.startsAt,
    sectionId: facts.sectionId,
    subjectId: facts.subjectId,
    teacherId: facts.teacherId!,
    curriculumId: curriculum?.id ?? null,
    chapterId: curriculum ? topic!.chapterId : null,
    topicIds: curriculum ? topic!.topicIds : [],
    taught: topic?.taught ?? taughtBySubject[facts.subjectId] ?? 'Revision for the examination.',
    notes: '',
    completed: true,
    savedAt: at(facts.date, facts.endsAt),
  };
}

export const noTeaching = (): TeachingData => ({
  registers: [],
  corrections: [],
  absenceNotices: [],
  classroomRecords: [],
  followUps: [],
});

/**
 * The registers and lesson records since the start of November, made from the published
 * routines. Only a school with a routine has any. Four things are left open on purpose, so
 * that the pages show work that is really waiting.
 */
export function addTeaching(data: Dataset, person: (key: string) => string) {
  if (data.timetables.length === 0) return;
  for (const day of daysBetween(firstDay, demoDate)) {
    const facts = factsOn(data, day);
    for (const item of facts) {
      if (item.paused || !item.teacherId) continue;
      if (at(day, item.endsAt) > demoNow) continue;
      const rules = policyOf(data, item).attendance!;
      const followed = topics[`${item.sectionId} ${item.subjectId}`] !== undefined;
      const open =
        // The second register of Monday that nobody handed in.
        (item.sectionId === 'c9-b' && day === '2026-11-16' && item.checkpoint === 'after_break') ||
        // This morning's register of one section is still missing altogether.
        (item.sectionId === 'c6-b' && day === demoDate) ||
        (item.sectionId === 'c10-a' && day === demoDate);
      if (!open && (isRequired(item, rules) || followed)) {
        data.registers.push(registerFrom(data, item));
      }
      if (day >= firstRecord && !(day === demoDate && item.sectionId === 'c10-a')) {
        data.classroomRecords.push(recordFrom(data, item));
      }
    }
    // Marked most of the way in the second period, then left without handing it in.
    const draft = facts.find(
      (item) => day === demoDate && item.sectionId === 'c10-a' && item.official,
    );
    if (draft) {
      const row = registerFrom(data, draft);
      data.registers.push({
        ...row,
        version: 1,
        state: 'draft',
        entries: row.entries.map((entry, index) =>
          index < row.entries.length - 2 ? entry : { ...entry, status: 'unmarked' as const },
        ),
        savedAt: at(day, '09:12'),
        submittedById: null,
        submittedAt: null,
        submissionKey: null,
        submissionPrint: null,
        events: row.events.slice(0, 1),
      });
    }
  }
  addCorrections(data, person);
  data.followUps.push({
    homeworkId: 'work-3',
    version: 1,
    reviewed: false,
    savedById: person('nasrin'),
    savedAt: at('2026-11-15', '09:40'),
    marks: rosterOn(data, 'c9-a', '2026-11-12').map(({ studentId }, index) => ({
      studentId,
      mark:
        index < 6 ? ('done' as const) : index === 6 ? ('not_done' as const) : ('pending' as const),
      note: index === 6 ? 'Will bring it on Wednesday' : '',
    })),
  });
}

/** One correction that waits, one that was applied and one that was refused. */
function addCorrections(data: Dataset, person: (key: string) => string) {
  const official = (day: string, section: string) =>
    data.registers.find((row) => row.date === day && row.sectionId === section && row.official)!;
  const change = (row: RegisterRow, index: number, after: Partial<RegisterEntryRow>) => {
    const entry = row.entries[index]!;
    return { studentId: entry.studentId, before: valueOf(entry), after: valueOf(after) };
  };

  const applied = official('2026-11-10', 'c9-b');
  const entry = applied.entries[4]!;
  applied.entries[4] = { ...entry, status: 'absent', minutesLate: undefined };
  const fixed = change(applied, 4, { status: 'late', minutesLate: 15 });
  applied.entries[4] = { ...entry, status: 'late', minutesLate: 15 };
  applied.version += 1;
  const reason = 'Came in after the register was read out';
  applied.events.push({
    kind: 'corrected',
    at: at('2026-11-11', '12:10'),
    byId: person('mahbub'),
    reason,
    changes: [fixed],
  });
  const waiting = official(demoDate, 'c9-b');
  const refused = official('2026-11-12', 'c9-a');
  data.corrections.push(
    {
      id: 'correction-3',
      version: 1,
      status: 'requested',
      registerId: waiting.id,
      reason: 'Was helping in the office with permission and joined us at 08:27',
      changes: [
        change(waiting, 2, { status: 'late', minutesLate: 12, note: 'Joined from the office' }),
      ],
      requestedById: person('sadia'),
      requestedAt: at(demoDate, '09:30'),
      decidedById: null,
      decidedAt: null,
      note: '',
    },
    {
      id: 'correction-2',
      version: 2,
      status: 'rejected',
      registerId: refused.id,
      reason: 'Marked the wrong roll',
      changes: [change(refused, 1, { status: 'excused' })],
      requestedById: person('nasrin'),
      requestedAt: at('2026-11-12', '13:40'),
      decidedById: person('mahbub'),
      decidedAt: at('2026-11-15', '09:05'),
      note: 'The office has no message about this student for that day',
    },
    {
      id: 'correction-1',
      version: 2,
      status: 'approved',
      registerId: applied.id,
      reason,
      changes: [fixed],
      requestedById: person('nasrin'),
      requestedAt: at('2026-11-11', '08:20'),
      decidedById: person('mahbub'),
      decidedAt: at('2026-11-11', '12:10'),
      note: '',
    },
  );
}
