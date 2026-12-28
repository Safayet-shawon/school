import type { LocalizedText, ProgressStatus } from '@/api/types';
import { lessonIdOf } from '../data/schedule';
import type { CurriculumRow, PlanningData, ProgressRow } from '../data/types';
import { personId, type PersonKey } from './people';
import { recordId } from './structure';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
const at = (day: string) => `${day}T11:00:00+06:00`;

type ChapterSeed = [
  key: string,
  term: 1 | 2 | 3,
  name: LocalizedText,
  lessons: number,
  target: string,
  topics: LocalizedText[],
];

/** Example chapters. A school enters its own from the textbook it follows. */
const mathematics: ChapterSeed[] = [
  [
    'sets',
    1,
    text('Sets and functions', 'সেট ও ফাংশন'),
    14,
    '2026-02-28',
    [
      text('Kinds of sets', 'সেটের প্রকারভেদ'),
      text('Operations on sets', 'সেটের প্রক্রিয়া'),
      text('Functions', 'ফাংশন'),
    ],
  ],
  [
    'algebra',
    1,
    text('Algebraic expressions', 'বীজগাণিতিক রাশি'),
    18,
    '2026-04-25',
    [text('Formulas', 'সূত্রাবলি'), text('Factors', 'উৎপাদক')],
  ],
  [
    'lines',
    2,
    text('Lines, angles and triangles', 'রেখা, কোণ ও ত্রিভুজ'),
    20,
    '2026-06-30',
    [text('Lines and angles', 'রেখা ও কোণ'), text('Theorems on triangles', 'ত্রিভুজের উপপাদ্য')],
  ],
  [
    'trigonometry',
    2,
    text('Trigonometric ratios', 'ত্রিকোণমিতিক অনুপাত'),
    16,
    '2026-08-27',
    [text('Ratios of an angle', 'কোণের অনুপাত'), text('Identities', 'অভেদাবলি')],
  ],
  [
    'measures',
    3,
    text('Area and volume', 'ক্ষেত্রফল ও আয়তন'),
    18,
    '2026-11-12',
    [
      text('Area of plane figures', 'সমতল ক্ষেত্রের ক্ষেত্রফল'),
      text('Volume of solids', 'ঘনবস্তুর আয়তন'),
    ],
  ],
  [
    'statistics',
    3,
    text('Statistics', 'পরিসংখ্যান'),
    10,
    '2026-11-26',
    [text('Frequency tables', 'গণসংখ্যা সারণি'), text('Mean, median and mode', 'গড়, মধ্যক ও প্রচুরক')],
  ],
];
const physics: ChapterSeed[] = [
  [
    'measurement',
    1,
    text('Physical quantities', 'ভৌত রাশি ও পরিমাপ'),
    10,
    '2026-03-15',
    [text('Units', 'একক'), text('Errors in measuring', 'পরিমাপের ত্রুটি')],
  ],
  [
    'motion',
    1,
    text('Motion', 'গতি'),
    14,
    '2026-04-28',
    [text('Speed and velocity', 'দ্রুতি ও বেগ'), text('Equations of motion', 'গতির সমীকরণ')],
  ],
  [
    'force',
    2,
    text('Force', 'বল'),
    14,
    '2026-08-20',
    [text('Laws of motion', 'গতিসূত্র'), text('Friction', 'ঘর্ষণ')],
  ],
  [
    'heat',
    3,
    text('Heat and temperature', 'তাপ ও তাপমাত্রা'),
    12,
    '2026-11-25',
    [text('Thermometers', 'থার্মোমিটার'), text('Expansion', 'প্রসারণ')],
  ],
];
const english: ChapterSeed[] = [
  [
    'reading',
    1,
    text('Reading for meaning', 'অর্থ বুঝে পড়া'),
    20,
    '2026-04-20',
    [text('Short passages', 'ছোট অনুচ্ছেদ'), text('New words', 'নতুন শব্দ')],
  ],
  [
    'writing',
    2,
    text('Writing paragraphs', 'অনুচ্ছেদ লেখা'),
    20,
    '2026-08-20',
    [text('Topic sentences', 'মূল বাক্য'), text('Linking ideas', 'ভাব জোড়া দেওয়া')],
  ],
  [
    'speaking',
    3,
    text('Speaking and listening', 'বলা ও শোনা'),
    16,
    '2026-11-24',
    [text('Dialogues', 'কথোপকথন'), text('Short talks', 'ছোট বক্তব্য')],
  ],
];
const bangla: ChapterSeed[] = [
  ['prose', 1, text('Prose', 'গদ্য'), 18, '2026-04-20', [text('Short stories', 'ছোটগল্প')]],
  ['poetry', 2, text('Poetry', 'কবিতা'), 16, '2026-08-20', [text('Rhythm', 'ছন্দ')]],
];

/** Starting syllabuses, progress and plans of the launch school. The others begin empty. */
export function curriculumSeeds(
  slug: string,
  timetables: PlanningData['timetables'],
): Pick<PlanningData, 'curriculums' | 'progress' | 'lessonPlans' | 'homework'> {
  if (slug !== 'rajarbag') {
    return { curriculums: [], progress: [], lessonPlans: [], homework: [] };
  }
  const id = (key: string) => recordId(slug, key);
  const person = (key: PersonKey) => personId(slug, key);
  const curriculum = (
    subject: string,
    level: number,
    revision: number,
    status: CurriculumRow['status'],
    seeds: readonly ChapterSeed[],
    day: string,
  ): CurriculumRow => ({
    id: `syllabus-${subject}-c${level}-${revision}`,
    version: 1,
    yearId: id('year-2026'),
    classId: id(`c${level}`),
    subjectId: id(subject),
    status,
    revision,
    chapters: seeds.map(([key, term, title, plannedLessons, targetDate, topics]) => ({
      id: `chapter-${subject}-c${level}-${key}`,
      termId: id(`term-2026-${term}`),
      title,
      objectives: '',
      topics: topics.map((topic, index) => ({
        id: `topic-${subject}-c${level}-${key}-${index + 1}`,
        title: topic,
      })),
      plannedLessons,
      targetDate,
    })),
    approvedById: status === 'draft' ? null : person('mahbub'),
    approvedAt: status === 'draft' ? null : at(day),
    note: '',
    updatedAt: at(day),
  });
  const line = (
    subject: string,
    level: number,
    letter: string,
    chapter: string,
    by: PersonKey,
    steps: [
      status: ProgressStatus,
      lessons: number,
      topics: number[],
      day: string,
      note?: string,
    ][],
    revision = 1,
  ): ProgressRow => ({
    sectionId: id(`c${level}-${letter}`),
    chapterId: `chapter-${subject}-c${level}-${chapter}`,
    lines: steps.map(([status, lessonsTaught, topics, day, note]) => ({
      status,
      topicIds: topics.map((number) => `topic-${subject}-c${level}-${chapter}-${number}`),
      lessonsTaught,
      note: note ?? '',
      byId: person(by),
      at: at(day),
      revision,
    })),
  });
  const maths = (letter: string, chapter: string, steps: Parameters<typeof line>[5]) =>
    line('mathematics', 9, letter, chapter, 'nasrin', steps, 2);

  // The next mathematics lessons of Class 9, Section B, straight from its routine.
  const routine = timetables.find((row) => row.id === 'routine-c9-b-2')!;
  const lessonOn = (weekday: number, date: string) => {
    const entry = routine.entries.find(
      (item) => item.weekday === weekday && item.subjectId === 'mathematics',
    );
    return entry ? lessonIdOf(date, routine.id, entry.id) : null;
  };
  const own = {
    sectionId: 'c9-b',
    subjectId: 'mathematics',
    teacherId: person('nasrin'),
    curriculumId: 'syllabus-mathematics-c9-2',
  };
  const file = {
    name: 'practice-sheet.pdf',
    contentType: 'application/pdf' as const,
    size: 84_000,
  };

  return {
    curriculums: [
      // Statistics came in with the second version. The first one stays readable.
      curriculum('mathematics', 9, 1, 'superseded', mathematics.slice(0, 5), '2026-01-03'),
      curriculum('mathematics', 9, 2, 'approved', mathematics, '2026-02-10'),
      curriculum('physics', 9, 1, 'approved', physics, '2026-01-05'),
      curriculum('mathematics', 10, 1, 'approved', mathematics, '2026-01-05'),
      curriculum('english', 8, 1, 'approved', english, '2026-01-06'),
      curriculum('bangla', 9, 1, 'draft', bangla, '2026-11-12'),
    ],
    progress: [
      maths('b', 'sets', [
        ['in_progress', 6, [1], '2026-01-28'],
        ['completed', 14, [1, 2, 3], '2026-02-26'],
      ]),
      maths('b', 'algebra', [['completed', 18, [1, 2], '2026-04-23']]),
      maths('b', 'lines', [
        ['completed', 20, [1, 2], '2026-06-29'],
        ['needs_revision', 20, [1, 2], '2026-07-14', 'Theorems need one more week'],
      ]),
      maths('b', 'trigonometry', [['completed', 16, [1, 2], '2026-08-26']]),
      maths('b', 'measures', [['in_progress', 12, [1], '2026-11-10']]),
      maths('a', 'sets', [['completed', 14, [1, 2, 3], '2026-02-25']]),
      maths('a', 'algebra', [['completed', 18, [1, 2], '2026-04-22']]),
      maths('a', 'lines', [['completed', 20, [1, 2], '2026-06-28']]),
      maths('a', 'trigonometry', [['completed', 16, [1, 2], '2026-08-25']]),
      maths('a', 'measures', [['completed', 18, [1, 2], '2026-11-11']]),
      maths('a', 'statistics', [['in_progress', 3, [1], '2026-11-16']]),
      line('physics', 9, 'a', 'measurement', 'golam', [['completed', 10, [1, 2], '2026-03-12']]),
      line('physics', 9, 'a', 'motion', 'golam', [['completed', 14, [1, 2], '2026-04-27']]),
      line('physics', 9, 'a', 'force', 'golam', [['in_progress', 9, [1], '2026-08-19']]),
      line('english', 8, 'a', 'reading', 'sadia', [['completed', 20, [1, 2], '2026-04-18']]),
      line('english', 8, 'a', 'writing', 'sadia', [['completed', 20, [1, 2], '2026-08-18']]),
      line('english', 8, 'a', 'speaking', 'sadia', [['in_progress', 7, [1], '2026-11-12']]),
    ],
    lessonPlans: [
      {
        ...own,
        id: 'plan-1',
        version: 2,
        status: 'published',
        title: 'Volume of a cylinder',
        date: '2026-11-18',
        lessonId: lessonOn(3, '2026-11-18'),
        chapterId: 'chapter-mathematics-c9-measures',
        topicIds: ['topic-mathematics-c9-measures-2'],
        objectives: 'Work out the volume of a cylinder from its radius and height.',
        activities: 'Measure two tins in pairs, then compare the results on the board.',
        materials: 'Two tins, rulers, squared paper',
        durationMinutes: 40,
        notes: '',
      },
      {
        ...own,
        id: 'plan-2',
        version: 1,
        status: 'draft',
        title: 'Reading a frequency table',
        date: '2026-11-22',
        lessonId: lessonOn(0, '2026-11-22'),
        chapterId: 'chapter-mathematics-c9-statistics',
        topicIds: ['topic-mathematics-c9-statistics-1'],
        objectives: 'Sort a set of marks into a frequency table.',
        activities: '',
        materials: '',
        durationMinutes: 40,
        notes: 'Bring the marks of the class test without names',
      },
    ],
    homework: [
      {
        ...own,
        id: 'work-1',
        version: 2,
        status: 'published',
        kind: 'homework',
        title: 'Area of plane figures',
        instructions: 'Questions 1 to 6 on the practice sheet. Show each step.',
        lessonPlanId: null,
        chapterId: 'chapter-mathematics-c9-measures',
        assignedOn: '2026-11-15',
        dueOn: '2026-11-18',
        files: [file],
        amendments: [
          {
            at: at('2026-11-16'),
            byId: person('nasrin'),
            reason: 'One more day for everyone',
            before: {
              title: 'Area of plane figures',
              instructions: 'Questions 1 to 6 on the practice sheet. Show each step.',
              assignedOn: '2026-11-15',
              dueOn: '2026-11-17',
            },
          },
        ],
      },
      {
        ...own,
        sectionId: 'c9-a',
        id: 'work-3',
        version: 2,
        status: 'published',
        kind: 'homework',
        title: 'Marks of the class test',
        instructions: 'Sort the marks on the sheet into a frequency table with five groups.',
        lessonPlanId: null,
        chapterId: 'chapter-mathematics-c9-statistics',
        assignedOn: '2026-11-09',
        dueOn: '2026-11-12',
        files: [],
        amendments: [],
      },
      {
        ...own,
        id: 'work-2',
        version: 1,
        status: 'draft',
        kind: 'classwork',
        title: 'Two tins',
        instructions: 'Measure both tins and work out how much water each one holds.',
        lessonPlanId: 'plan-1',
        chapterId: 'chapter-mathematics-c9-measures',
        assignedOn: '2026-11-18',
        dueOn: '2026-11-18',
        files: [],
        amendments: [],
      },
    ],
  };
}
