import type {
  ComponentMark,
  ExamConfig,
  ExamSessionInput,
  ExamSubjectInput,
  ExamType,
  QuestionContent,
} from '@/api/types';
import { calculate, publishedMark, recalculated, snapshot } from '../data/exam-results';
import { candidates, dutyProblem, suggestSeats } from '../data/exam-rooms';
import type {
  DutyRow,
  ExamEventRow,
  ExaminationData,
  ExamRow,
  MarksEntryRow,
  MarksRegisterRow,
  PaperRow,
  QuestionRow,
} from '../data/exam-types';
import { openRegisters, studentsOf } from '../data/examinations';
import type { Dataset } from '../data/types';
import type { PersonKey } from './people';
import { recordId } from './structure';

const typeSeeds: [id: string, category: ExamType['category'], en: string, bn: string][] = [
  ['class-test', 'class_test', 'Class test', 'শ্রেণি পরীক্ষা'],
  ['continuous', 'continuous', 'Continuous assessment', 'ধারাবাহিক মূল্যায়ন'],
  ['midterm', 'midterm', 'Mid-term examination', 'মধ্যপর্ব পরীক্ষা'],
  ['half-yearly', 'half_yearly', 'Half-yearly examination', 'অর্ধবার্ষিক পরীক্ষা'],
  ['annual', 'annual', 'Annual examination', 'বার্ষিক পরীক্ষা'],
  ['practical', 'practical', 'Practical examination', 'ব্যবহারিক পরীক্ষা'],
  ['subject', 'subject_specific', 'Subject test', 'বিষয়ভিত্তিক পরীক্ষা'],
];

/** The kinds of examinations are a starting list. Every school names and adds its own. */
export const noExaminations = (): ExaminationData => ({
  examTypes: typeSeeds.map(([id, category, en, bn]) => ({
    id: `ext_${id}`,
    version: 1,
    name: { en, bn },
    category,
    active: true,
  })),
  exams: [],
  marksRegisters: [],
  resultCorrections: [],
  seating: [],
  duties: [],
  admitCards: [],
  questions: [],
  papers: [],
  examRequests: [],
});

const at = (day: string, time: string) => `${day}T${time}:00+06:00`;

type Part = ExamSubjectInput['components'][number];
const part = (
  id: string,
  kind: Part['kind'],
  maxMarks: number,
  passMarks: number | null,
  weight = 0,
): Part => {
  const names: Record<Part['kind'], Part['name']> = {
    theory: { en: 'Written', bn: 'লিখিত' },
    mcq: { en: 'Multiple choice', bn: 'বহুনির্বাচনি' },
    practical: { en: 'Practical', bn: 'ব্যবহারিক' },
    oral: { en: 'Oral', bn: 'মৌখিক' },
    assignment: { en: 'Assignment', bn: 'অ্যাসাইনমেন্ট' },
    other: { en: 'Other', bn: 'অন্যান্য' },
  };
  return { id, name: names[kind], kind, maxMarks, passMarks, weight };
};

/** A number that looks thrown and never changes. The demo shows the same marks every time. */
function spread(...parts: (string | number)[]) {
  let hash = 7;
  for (const letter of parts.join('|')) hash = (hash * 31 + letter.charCodeAt(0)) % 100_003;
  return (hash % 1000) / 1000;
}

const questionSeeds: [
  id: string,
  by: PersonKey,
  classKey: string,
  subject: string,
  chapter: string | null,
  topic: string,
  kind: QuestionContent['kind'],
  marks: number,
  difficulty: QuestionContent['difficulty'],
  text: string,
  options: string[],
  answer: string,
  guideline: string,
  status: QuestionRow['status'],
][] = [
  // prettier-ignore
  ['m1', 'nasrin', 'c9', 'mathematics', 'sets', 'Union of sets', 'mcq', 1, 'easy', 'If A = {1, 2, 3} and B = {3, 4}, how many elements does A ∪ B have?', ['4*', '5', '3', '2'], '', '', 'active'],
  // prettier-ignore
  ['m2', 'nasrin', 'c9', 'mathematics', 'algebra', 'Factorising', 'mcq', 1, 'medium', 'Which one is a factor of x² − 5x + 6?', ['x − 2*', 'x + 2', 'x − 6', 'x + 3'], '', '', 'active'],
  // prettier-ignore
  ['m3', 'nasrin', 'c9', 'mathematics', 'algebra', 'Value of an expression', 'short', 5, 'medium', 'If a + 1/a = 3, find the value of a² + 1/a².', [], '7', 'Two marks for squaring both sides, three for the value.', 'active'],
  // prettier-ignore
  ['m4', 'nasrin', 'c9', 'mathematics', 'trigonometry', 'Height of a tower', 'creative', 10, 'hard', 'The shadow of a water tower in an imaginary village is 20 metres long when the sun stands at 60°. Draw the figure and find the height of the tower.', [], '20√3 metres, about 34.6 metres', 'Three marks for the figure, four for the ratio, three for the result.', 'active'],
  // prettier-ignore
  ['m5', 'nasrin', 'c9', 'mathematics', 'measures', 'Area of a triangle', 'descriptive', 8, 'medium', 'The sides of a triangular garden are 13, 14 and 15 metres. Find its area.', [], '84 square metres', 'Three marks for the half perimeter, five for the area.', 'active'],
  // prettier-ignore
  ['m6', 'nasrin', 'c9', 'mathematics', 'lines', 'Angles', 'short', 5, 'easy', 'Two angles of a triangle are 48° and 67°. Find the third angle.', [], '65°', '', 'draft'],
  // prettier-ignore
  ['p1', 'golam', 'c9', 'physics', 'measurement', 'একক', 'mcq', 1, 'easy', 'বলের একক কোনটি?', ['নিউটন*', 'জুল', 'ওয়াট', 'প্যাসকেল'], '', '', 'active'],
  // prettier-ignore
  ['p2', 'golam', 'c9', 'physics', 'motion', 'ত্বরণ', 'short', 5, 'medium', 'স্থির অবস্থা থেকে একটি খেলনা গাড়ি ৪ সেকেন্ডে ১২ মি/সে বেগ পায়। এর ত্বরণ কত?', [], '৩ মি/সে²', 'সূত্রের জন্য ২, মানের জন্য ৩ নম্বর।', 'active'],
  // prettier-ignore
  ['p3', 'golam', 'c9', 'physics', 'force', 'নিউটনের সূত্র', 'creative', 10, 'hard', 'কাল্পনিক একটি কারখানায় ৫০ কেজি ভরের একটি বাক্স ১০০ নিউটন বলে ঠেলা হলো। ঘর্ষণ ২৫ নিউটন হলে বাক্সটির ত্বরণ বের করো এবং ফলাফল ব্যাখ্যা করো।', [], '১.৫ মি/সে²', 'লব্ধি বল ৩, ত্বরণ ৪, ব্যাখ্যা ৩ নম্বর।', 'active'],
  // prettier-ignore
  ['p4', 'golam', 'c9', 'physics', 'heat', 'তাপমাত্রা', 'descriptive', 8, 'medium', 'তাপ ও তাপমাত্রার মধ্যে চারটি পার্থক্য লেখো।', [], '', 'প্রতিটি সঠিক পার্থক্যের জন্য ২ নম্বর।', 'active'],
  // prettier-ignore
  ['e1', 'sadia', 'c9', 'english', null, 'Tenses', 'short', 5, 'easy', 'Fill in the gaps with the right form of the verb: "Rumi ___ (go) to the park every Friday, but yesterday she ___ (stay) at home."', [], 'goes; stayed', 'Two and a half marks for each gap.', 'active'],
  // prettier-ignore
  ['e2', 'sadia', 'c9', 'english', null, 'Paragraph', 'descriptive', 10, 'medium', 'Write a paragraph of about 150 words on "A rainy day at an imaginary school".', [], '', 'Content four, language four, order two.', 'active'],
  // prettier-ignore
  ['b1', 'habibur', 'c9', 'bangla', 'prose', 'অনুচ্ছেদ', 'descriptive', 10, 'medium', '“আমার কল্পনার গ্রাম” বিষয়ে একটি অনুচ্ছেদ লেখো।', [], '', 'বিষয়বস্তু ৫, ভাষা ৩, বানান ২ নম্বর।', 'active'],
  // prettier-ignore
  ['b2', 'habibur', 'c9', 'bangla', 'poetry', 'ছন্দ', 'short', 5, 'easy', 'অন্ত্যমিল বলতে কী বোঝায়? নিজের লেখা দুটি চরণ দিয়ে দেখাও।', [], '', 'সংজ্ঞা ২, উদাহরণ ৩ নম্বর।', 'active'],
];

/**
 * One examination for every stage of the work: published, corrected, ready, in progress, planned
 * and being prepared. The marks belong to invented students and come from fixed arithmetic.
 */
export function addExaminations(data: Dataset, person: (key: PersonKey) => string) {
  // The other demo schools have no routine yet. They show how the pages look when empty.
  if (data.timetables.length === 0) return;
  const id = (key: string) => recordId(data.institution, key);
  let lines = 0;
  const line = (kind: string, when: string, by: PersonKey, reason = ''): ExamEventRow => ({
    id: `exh_${(lines += 1)}`,
    at: when,
    byId: person(by),
    kind,
    reason,
  });

  /** One subject. The IDs of its parts stay the same in every examination of the demo. */
  const subject = (
    examKey: string,
    classKey: string,
    key: string,
    sections: string[],
    parts: Part[],
    more: Partial<ExamSubjectInput> = {},
  ): ExamSubjectInput => ({
    id: `sub_${examKey}_${classKey}_${key}`,
    subjectId: id(key),
    classId: id(classKey),
    sectionIds: sections.map(id),
    optional: false,
    weight: 1,
    passPercent: null,
    combine: 'marks',
    components: parts.map((item) => ({ ...item, id: `${examKey}_${classKey}_${key}_${item.id}` })),
    ...more,
  });

  const session = (
    item: ExamSubjectInput,
    date: string,
    [startsAt, endsAt]: [string, string],
    rooms: string[],
    sectionIds = item.sectionIds,
  ): ExamSessionInput => ({
    id: `ses_${item.id}_${date}`,
    examSubjectId: item.id,
    componentIds: item.components
      .filter((one) => one.kind === 'theory' || one.kind === 'mcq')
      .map((one) => one.id),
    sectionIds,
    date,
    startsAt,
    endsAt,
    roomIds: rooms.map(id),
  });

  const addExam = (
    key: string,
    config: Pick<
      ExamConfig,
      'name' | 'typeId' | 'startsOn' | 'endsOn' | 'marksOpenOn' | 'marksCloseOn' | 'subjects'
    > &
      Partial<ExamConfig>,
    sessions: ExamSessionInput[],
    published: string | null,
  ): ExamRow => {
    const row: ExamRow = {
      id: `exm_${key}`,
      version: 2,
      reference: `EX-26-${String(data.exams.length + 1).padStart(3, '0')}`,
      config: {
        yearId: id('year-2026'),
        termId: null,
        gradingRevision: 1,
        templateId: data.policies.grading[0]!.grading!.templates[0]!.id,
        sectionIds: [...new Set(config.subjects.flatMap((item) => item.sectionIds))],
        approvalsNeeded: 1,
        invigilatorsPerRoom: 1,
        ...config,
      },
      cancelled: false,
      sessions,
      schedules: [],
      results: [],
      createdById: person('rafiq'),
      events: [line('created', at(published ?? '2026-11-15', '09:30'), 'rafiq')],
    };
    data.exams.push(row);
    if (published) {
      row.events.push(line('schedule_published', at(published, '11:00'), 'rafiq'));
      row.schedules.push({
        version: 1,
        publishedAt: at(published, '11:00'),
        byId: person('rafiq'),
        reason: '',
        sessions: structuredClone(sessions),
      });
      openRegisters(data, row);
    }
    return row;
  };

  const register = (exam: ExamRow, item: ExamSubjectInput, section: string) =>
    data.marksRegisters.find(
      (row) =>
        row.examId === exam.id && row.examSubjectId === item.id && row.sectionId === id(section),
    )!;

  /** Marks between about a quarter and full, steady for one student over all subjects. */
  const marksOf = (exam: ExamRow, row: MarksRegisterRow): MarksEntryRow[] => {
    const item = exam.config.subjects.find((one) => one.id === row.examSubjectId)!;
    return studentsOf(data, exam, row).map(({ studentId, roll }) => {
      const steady = 0.42 + spread(studentId) * 0.5;
      return {
        studentId,
        roll,
        components: item.components.map(({ id: componentId, maxMarks }) => {
          const share = steady + (spread(studentId, componentId) - 0.5) * 0.22;
          return {
            componentId,
            state: 'present' as const,
            marks: Math.max(0, Math.min(maxMarks, Math.round(share * maxMarks))),
          };
        }),
      };
    });
  };

  interface Progress {
    state: MarksRegisterRow['state'];
    day: string;
    verifiedOn?: string;
    change?: (entries: MarksEntryRow[]) => void;
  }

  /** Takes a register as far as the state says, with everybody who had to act on the way. */
  const progress = (
    exam: ExamRow,
    row: MarksRegisterRow,
    { state, day, verifiedOn = day, change }: Progress,
  ) => {
    const entries = marksOf(exam, row);
    change?.(entries);
    row.draft = entries;
    row.state = state;
    row.version = 2;
    const teacher = row.teacherId!;
    row.events.push({ ...line('marks_started', at(day, '14:10'), 'rafiq'), byId: teacher });
    if (state === 'draft') return;
    row.submissions.push({
      round: 1,
      at: at(day, '15:20'),
      byId: teacher,
      entries: structuredClone(entries),
    });
    row.events.push({ ...line('marks_submitted', at(day, '15:20'), 'rafiq'), byId: teacher });
    if (state === 'submitted') return;
    row.verifiedById = person('rafiq');
    row.events.push(line('marks_verified', at(verifiedOn, '16:30'), 'rafiq'));
    if (state === 'verified') return;
    row.approvals.push({ byId: person('mahbub'), at: at(verifiedOn, '17:15') });
    row.events.push(line('marks_approved', at(verifiedOn, '17:15'), 'mahbub'));
  };

  const finish = (exam: ExamRow, day: string, publishedOn: string, note: string) => {
    for (const row of data.marksRegisters.filter((item) => item.examId === exam.id)) {
      progress(exam, row, { state: 'approved', day });
    }
    exam.results.push(
      snapshot(data, exam, calculate(data, exam), {
        publishedAt: at(publishedOn, '12:00'),
        byId: person('rafiq'),
        reason: note,
        correctionId: null,
      }),
    );
    exam.events.push(line('results_published', at(publishedOn, '12:00'), 'rafiq', note));
  };

  const nine = ['c9-a', 'c9-b'];
  const written = [part('written', 'theory', 70, 23), part('mcq', 'mcq', 30, 10)];
  const withPractical = [
    part('written', 'theory', 50, 17),
    part('mcq', 'mcq', 25, 8),
    part('practical', 'practical', 25, 8),
  ];
  const morning: [string, string] = ['09:00', '12:00'];

  /* ---------------------------------------------------- Half-yearly, finished long ago */

  const allNine = (key: string) => [
    subject(key, 'c9', 'bangla', nine, written),
    subject(key, 'c9', 'english', nine, [part('written', 'theory', 100, null)]),
    subject(key, 'c9', 'mathematics', nine, written),
    subject(key, 'c9', 'physics', nine, withPractical),
    subject(key, 'c9', 'religion', nine, written),
    subject(key, 'c9', 'global-studies', nine, written),
  ];
  const half = allNine('half');
  const halfDays = ['06-14', '06-15', '06-16', '06-17', '06-18', '06-21'];
  const halfYearly = addExam(
    'half',
    {
      name: { en: 'Half-yearly examination 2026', bn: 'অর্ধবার্ষিক পরীক্ষা ২০২৬' },
      typeId: 'ext_half-yearly',
      startsOn: '2026-06-14',
      endsOn: '2026-06-25',
      marksOpenOn: '2026-06-15',
      marksCloseOn: '2026-07-05',
      subjects: half,
    },
    half.map((item, index) =>
      session(item, `2026-${halfDays[index]!}`, morning, ['room-307', 'room-308']),
    ),
    '2026-05-24',
  );
  finish(halfYearly, '2026-06-30', '2026-07-12', 'Approved in the meeting of teachers');

  /* --------------------------------------------- October test, published and corrected */

  const october = [
    subject('oct', 'c9', 'mathematics', nine, [part('written', 'theory', 30, null)]),
    subject('oct', 'c9', 'english', nine, [part('written', 'theory', 30, null)]),
    subject('oct', 'c9', 'physics', nine, [
      part('written', 'theory', 20, null),
      part('mcq', 'mcq', 10, null),
    ]),
    subject('oct', 'c10', 'mathematics', ['c10-a'], [part('written', 'theory', 30, null)]),
    subject('oct', 'c10', 'english', ['c10-a'], [part('written', 'theory', 30, null)]),
  ];
  const octoberDays = ['10-18', '10-19', '10-20', '10-18', '10-19'];
  const monthly = addExam(
    'oct',
    {
      name: { en: 'Monthly test, October 2026', bn: 'মাসিক পরীক্ষা, অক্টোবর ২০২৬' },
      typeId: 'ext_class-test',
      startsOn: '2026-10-18',
      endsOn: '2026-10-22',
      marksOpenOn: '2026-10-18',
      marksCloseOn: '2026-11-02',
      subjects: october,
    },
    october.map((item, index) =>
      session(
        item,
        `2026-${octoberDays[index]!}`,
        ['09:00', '10:00'],
        item.classId === id('c10') ? ['room-412'] : ['room-307', 'room-308'],
      ),
    ),
    '2026-10-08',
  );
  finish(monthly, '2026-10-29', '2026-11-08', '');

  const correct = (
    key: string,
    item: ExamSubjectInput,
    index: number,
    section: string,
    by: PersonKey,
    plus: number,
    reason: string,
    when: string,
  ) => {
    const version = monthly.results.at(-1)!;
    const student = version.students.filter((one) => one.section.id === id(section))[index]!;
    const component = item.components[0]!;
    const facts = {
      studentId: student.student.id,
      examSubjectId: item.id,
      componentId: component.id,
    };
    const before = publishedMark(version, facts)!;
    const row: Dataset['resultCorrections'][number] = {
      id: `rco_${key}`,
      version: 1,
      status: 'requested',
      examId: monthly.id,
      resultVersion: version.version,
      newVersion: null,
      sectionId: id(section),
      ...facts,
      before,
      after: { ...before, marks: Math.min(component.maxMarks, before.marks! + plus) },
      reason,
      requestedById: person(by),
      requestedAt: when,
      decisions: [],
    };
    data.resultCorrections.push(row);
    return row;
  };
  // prettier-ignore
  const done = correct('1', october[0]!, 3, 'c9-a', 'nasrin', 4, 'One answer on the last page was not counted', at('2026-11-10', '10:15'));
  const next = snapshot(data, monthly, recalculated(data, monthly.results[0]!, done), {
    publishedAt: at('2026-11-11', '12:30'),
    byId: person('mahbub'),
    reason: done.reason,
    correctionId: done.id,
  });
  monthly.results.push(next);
  monthly.events.push(line('result_corrected', at('2026-11-11', '12:30'), 'mahbub', done.reason));
  Object.assign(done, {
    version: 2,
    status: 'approved',
    newVersion: 2,
    decisions: [
      {
        byId: person('mahbub'),
        at: at('2026-11-11', '12:30'),
        decision: 'approved',
        note: 'Checked with the answer script',
      },
    ],
  });
  // prettier-ignore
  correct('2', october[1]!, 5, 'c9-b', 'sadia', 3, 'The marks of two questions were added wrongly', at('2026-11-16', '13:40'));

  /* ------------------------------------------------- Model test, in every stage at once */

  const model = allNine('model');
  const modelDays = ['11-08', '11-09', '11-10', '11-11', '11-12', '11-12'];
  const modelTest = addExam(
    'model',
    {
      name: { en: 'Model test before the annual examination', bn: 'বার্ষিক পরীক্ষার আগের মডেল টেস্ট' },
      typeId: 'ext_midterm',
      termId: id('term-2026-3'),
      startsOn: '2026-11-08',
      endsOn: '2026-11-12',
      marksOpenOn: '2026-11-09',
      marksCloseOn: '2026-11-19',
      subjects: model,
    },
    model.map((item, index) =>
      session(
        item,
        `2026-${modelDays[index]!}`,
        index === 5 ? ['12:15', '13:15'] : ['09:00', '11:30'],
        ['room-307', 'room-308'],
      ),
    ),
    '2026-10-25',
  );
  const [bangla, english, mathematics, physics, religion, studies] = model as [
    ExamSubjectInput,
    ExamSubjectInput,
    ExamSubjectInput,
    ExamSubjectInput,
    ExamSubjectInput,
    ExamSubjectInput,
  ];
  const empty = (componentId: string): ComponentMark => ({
    componentId,
    state: 'not_entered',
    marks: null,
  });
  const absent = (entry: MarksEntryRow) => {
    entry.components = entry.components.map(({ componentId }) => ({
      componentId,
      state: 'absent',
      marks: null,
    }));
  };
  const open = (from: number) => (entries: MarksEntryRow[]) =>
    entries.slice(from).forEach((entry) => {
      entry.components = entry.components.map((mark) => empty(mark.componentId));
    });
  const take = (item: ExamSubjectInput, section: string, how: Progress) => {
    const row = register(modelTest, item, section);
    progress(modelTest, row, how);
    return row;
  };
  take(bangla, 'c9-a', { state: 'approved', day: '2026-11-11', verifiedOn: '2026-11-12' });
  take(religion, 'c9-a', { state: 'approved', day: '2026-11-15', verifiedOn: '2026-11-16' });
  take(religion, 'c9-b', { state: 'approved', day: '2026-11-15', verifiedOn: '2026-11-16' });
  take(physics, 'c9-a', { state: 'verified', day: '2026-11-15', verifiedOn: '2026-11-16' });
  take(mathematics, 'c9-a', { state: 'submitted', day: '2026-11-16' });
  take(english, 'c9-a', {
    state: 'submitted',
    day: '2026-11-12',
    change: (entries) => absent(entries[6]!),
  });
  take(studies, 'c9-a', { state: 'submitted', day: '2026-11-16' });
  take(english, 'c9-b', { state: 'draft', day: '2026-11-16', change: open(7) });
  take(studies, 'c9-b', { state: 'draft', day: '2026-11-16', change: open(4) });

  const moderated = take(bangla, 'c9-b', {
    state: 'verified',
    day: '2026-11-11',
    verifiedOn: '2026-11-15',
  });
  const entry = moderated.draft[2]!;
  const before = entry.components[0]!;
  moderated.adjustments.push({
    id: 'adj_1',
    version: 1,
    round: 1,
    status: 'proposed',
    studentId: entry.studentId,
    componentId: before.componentId,
    before,
    after: { ...before, marks: before.marks! + 3 },
    reason: 'Question 5 was marked more strictly than in the other section',
    byId: person('rafiq'),
    at: at('2026-11-16', '15:05'),
    decidedById: null,
    decidedAt: null,
    note: '',
  });
  moderated.events.push(line('adjustment_proposed', at('2026-11-16', '15:05'), 'rafiq'));

  const returned = take(physics, 'c9-b', { state: 'submitted', day: '2026-11-15' });
  returned.state = 'draft';
  returned.version = 3;
  returned.returned = 'The practical marks of rolls 4 and 5 look exchanged. Please check them.';
  returned.events.push(
    line('marks_returned', at('2026-11-16', '16:40'), 'rafiq', returned.returned),
  );

  /* --------------------------------------------------------- Physics test, all approved */

  const chapter = subject(
    'phy',
    'c10',
    'physics',
    ['c10-a'],
    [part('written', 'theory', 20, null), part('practical', 'practical', 10, 4)],
  );
  const physicsTest = addExam(
    'phy',
    {
      name: { en: 'Physics chapter test, class 10', bn: 'পদার্থবিজ্ঞান অধ্যায় পরীক্ষা, দশম শ্রেণি' },
      typeId: 'ext_subject',
      startsOn: '2026-11-09',
      endsOn: '2026-11-10',
      marksOpenOn: '2026-11-10',
      marksCloseOn: '2026-11-16',
      subjects: [chapter],
    },
    [session(chapter, '2026-11-10', ['09:00', '10:00'], ['room-412'])],
    '2026-11-01',
  );
  progress(physicsTest, register(physicsTest, chapter, 'c10-a'), {
    state: 'approved',
    day: '2026-11-12',
    verifiedOn: '2026-11-15',
  });

  /* -------------------------------------------------------- Annual examination, planned */

  const day = ['c8-c'];
  const annualSubjects = [
    ...allNine('annual'),
    subject('annual', 'c10', 'bangla', ['c10-a'], written),
    subject('annual', 'c10', 'english', ['c10-a'], [part('written', 'theory', 100, null)]),
    subject('annual', 'c10', 'mathematics', ['c10-a'], written),
    subject('annual', 'c10', 'physics', ['c10-a'], withPractical),
    subject('annual', 'c10', 'religion', ['c10-a'], written),
    subject('annual', 'c8', 'bangla', day, written),
    subject('annual', 'c8', 'english', day, [part('written', 'theory', 100, null)]),
    subject('annual', 'c8', 'mathematics', day, written),
  ];
  const annualDays = ['11-29', '11-30', '12-01', '12-02', '12-03', '12-06'];
  const annualDate = (item: ExamSubjectInput) =>
    `2026-${annualDays[half.findIndex((one) => one.subjectId === item.subjectId)]!}`;
  const annualRooms = (item: ExamSubjectInput) =>
    item.classId === id('c9')
      ? ['room-307', 'room-308']
      : item.classId === id('c10')
        ? ['room-412']
        : ['room-207'];
  const annual = addExam(
    'annual',
    {
      name: { en: 'Annual examination 2026', bn: 'বার্ষিক পরীক্ষা ২০২৬' },
      typeId: 'ext_annual',
      startsOn: '2026-11-29',
      endsOn: '2026-12-10',
      marksOpenOn: '2026-12-01',
      marksCloseOn: '2026-12-17',
      subjects: annualSubjects,
    },
    annualSubjects.map((item) =>
      session(
        item,
        annualDate(item),
        item.classId === id('c8') ? ['13:00', '16:00'] : morning,
        annualRooms(item),
      ),
    ),
    '2026-11-05',
  );
  const first = annual.sessions[0]!;
  const reason = 'Classes 9 and 10 no longer share the hall';
  annual.schedules.unshift({
    ...structuredClone(annual.schedules[0]!),
    version: 1,
    publishedAt: at('2026-11-05', '11:00'),
    sessions: structuredClone(annual.sessions).map((item) => ({
      ...item,
      roomIds: item.sectionIds.includes(id('c8-c')) ? item.roomIds : [id('room-hall')],
      ...(item.sectionIds.includes(id('c10-a')) ? { roomIds: [id('room-411')] } : {}),
    })),
  });
  Object.assign(annual.schedules[1]!, {
    version: 2,
    publishedAt: at('2026-11-12', '10:20'),
    reason,
  });
  annual.events.push(line('schedule_changed', at('2026-11-12', '10:20'), 'rafiq', reason));

  const rooms = first.roomIds.map((roomId) => ({ roomId, rows: 4, columns: 3 }));
  const { seats } = suggestSeats(data, first, { rooms, order: 'mixed' });
  data.seating.push({
    id: 'sea_1',
    version: 2,
    examId: annual.id,
    sessionId: first.id,
    rooms,
    seats,
    published: [
      {
        version: 1,
        publishedAt: at('2026-11-15', '14:30'),
        byId: person('rafiq'),
        reason: '',
        rooms,
        seats,
      },
    ],
  });
  const second = annual.sessions[1]!;
  data.seating.push({
    id: 'sea_2',
    version: 1,
    examId: annual.id,
    sessionId: second.id,
    rooms,
    // Three students still wait for a seat.
    seats: suggestSeats(data, second, { rooms, order: 'roll' }).seats.slice(0, -3),
    published: [],
  });

  const duty = (
    sessionId: string,
    roomId: string,
    status: DutyRow['status'],
    events: ExamEventRow[],
    not: string[] = [],
  ) => {
    // Whoever is free and has the fewest duties, in the order of the list of members.
    const free = data.members
      .filter((member) => member.category === 'teacher' && !not.includes(member.userId))
      .filter(
        (member) =>
          dutyProblem(data, annual, { sessionId, roomId, staffId: member.userId }) === null,
      )
      .map((member) => ({
        staffId: member.userId,
        held: data.duties.filter((row) => row.staffId === member.userId).length,
      }))
      .sort((a, b) => a.held - b.held)[0];
    if (!free) return undefined;
    const row: DutyRow = {
      id: `dty_${data.duties.length + 1}`,
      version: status === 'draft' ? 1 : 2,
      status,
      examId: annual.id,
      sessionId,
      roomId,
      staffId: free.staffId,
      events,
    };
    data.duties.push(row);
    return row;
  };
  for (const item of annual.sessions.slice(0, 2)) {
    for (const roomId of item.roomIds) {
      duty(item.id, roomId, 'published', [
        line('duty_assigned', at('2026-11-15', '12:00'), 'rafiq'),
        line('duty_published', at('2026-11-15', '12:30'), 'rafiq'),
      ]);
    }
  }
  const third = annual.sessions[2]!;
  const swapped = duty(third.id, third.roomIds[0]!, 'published', [
    line('duty_assigned', at('2026-11-15', '12:05'), 'rafiq'),
    line('duty_published', at('2026-11-15', '12:30'), 'rafiq'),
    line('duty_replaced', at('2026-11-16', '09:45'), 'rafiq', 'Has a hospital appointment'),
  ]);
  if (swapped) {
    swapped.status = 'replaced';
    const assigned = line('duty_assigned', at('2026-11-16', '09:45'), 'rafiq');
    duty(third.id, third.roomIds[0]!, 'published', [assigned], [swapped.staffId]);
  }
  duty(third.id, third.roomIds[1]!, 'draft', [
    line('duty_assigned', at('2026-11-16', '10:10'), 'rafiq'),
  ]);

  candidates(data, annual)
    .filter((student) => student.sectionId === id('c10-a'))
    .slice(0, 6)
    .forEach(({ studentId }, index) => {
      data.admitCards.push({
        id: `adm_${index + 1}`,
        number: `${annual.reference}-${String(index + 1).padStart(4, '0')}`,
        issue: 1,
        examId: annual.id,
        studentId,
        issuedAt: at(index < 2 ? '2026-11-09' : '2026-11-16', '11:15'),
        byId: person('rafiq'),
        reason: '',
        // Two cards were printed before the rooms changed.
        scheduleVersion: index < 2 ? 1 : 2,
        clearance: 'clear',
      });
    });

  /* --------------------------------------------------------- Class test, being prepared */

  const december = [
    subject('dec', 'c9', 'mathematics', nine, [part('written', 'theory', 20, null)]),
    subject('dec', 'c9', 'bangla', nine, [part('written', 'theory', 20, null)]),
  ];
  addExam(
    'dec',
    {
      name: { en: 'Class test, December 2026', bn: 'শ্রেণি পরীক্ষা, ডিসেম্বর ২০২৬' },
      typeId: 'ext_class-test',
      startsOn: '2026-12-13',
      endsOn: '2026-12-17',
      marksOpenOn: '2026-12-14',
      marksCloseOn: '2026-12-19',
      subjects: december,
    },
    [
      session(december[0]!, '2026-12-14', ['09:00', '10:00'], ['room-307', 'room-308']),
      // Victory Day. The check has to find this before anybody else does.
      session(december[1]!, '2026-12-16', ['09:00', '10:00'], ['room-307', 'room-308']),
    ],
    null,
  );

  /* ------------------------------------------------------------- Questions and papers */

  for (const [key, by, classKey, name, chapterKey, topic, kind, ...rest] of questionSeeds) {
    const [marks, difficulty, text, options, answer, guideline, status] = rest;
    data.questions.push({
      id: `qst_${key}`,
      version: 1,
      status,
      authorId: person(by),
      revisions: [
        {
          revision: 1,
          at: at('2026-11-10', '14:00'),
          byId: person(by),
          content: {
            subjectId: id(name),
            classId: id(classKey),
            chapterId: chapterKey && id(`chapter-${name}-${classKey}-${chapterKey}`),
            topic,
            kind,
            marks,
            difficulty,
            text,
            options: options.map((option) => ({
              text: option.replace(/\*$/, ''),
              correct: option.endsWith('*'),
            })),
            answer,
            guideline,
          },
        },
      ],
    });
  }

  const paper = (
    by: PersonKey,
    item: ExamSubjectInput,
    title: string,
    sections: [title: string, questions: string[]][],
    status: PaperRow['status'],
  ) => {
    const number = data.papers.length + 1;
    const ids = sections.flatMap(([, keys]) => keys.map((key) => `qst_${key}`));
    const steps: ExamEventRow[] = [line('created', at('2026-11-12', '10:00'), by)];
    if (status !== 'draft') steps.push(line('paper_submitted', at('2026-11-15', '13:00'), by));
    if (status === 'approved' || status === 'locked') {
      steps.push(line('paper_approved', at('2026-11-16', '11:30'), 'rafiq'));
    }
    if (status === 'locked') {
      steps.push(line('paper_locked', at('2026-11-16', '11:45'), 'rafiq'));
    }
    data.papers.push({
      id: `qpr_${number}`,
      version: steps.length,
      reference: `QP-26-${String(number).padStart(3, '0')}`,
      revision: 1,
      status,
      authorId: person(by),
      updatedAt: steps.at(-1)!.at,
      content: {
        examId: annual.id,
        examSubjectId: item.id,
        title,
        minutes: 180,
        instructions: 'Demonstration paper. All questions are invented.',
        sections: sections.map(([name, keys], index) => ({
          id: `part_${number}_${index + 1}`,
          title: name,
          instructions: '',
          items: keys.map((key) => ({
            questionId: `qst_${key}`,
            marks: questionSeeds.find((row) => row[0] === key)![7],
          })),
        })),
      },
      pinned: status === 'draft' ? [] : ids.map((questionId) => ({ questionId, revision: 1 })),
      returned: null,
      submittedById: status === 'draft' ? null : person(by),
      earlier: [],
      access: [],
      events: steps,
    });
  };
  const [annualBangla, annualEnglish, annualMaths, annualPhysics] = annualSubjects;
  // prettier-ignore
  paper('nasrin', annualMaths!, 'Mathematics, class 9', [['Multiple choice', ['m1', 'm2']], ['Written', ['m3', 'm4', 'm5']]], 'draft');
  paper('sadia', annualEnglish!, 'English, class 9', [['Written', ['e1', 'e2']]], 'in_review');
  // prettier-ignore
  paper('golam', annualPhysics!, 'পদার্থবিজ্ঞান, নবম শ্রেণি', [['বহুনির্বাচনি', ['p1']], ['লিখিত', ['p2', 'p3', 'p4']]], 'approved');
  paper('habibur', annualBangla!, 'বাংলা, নবম শ্রেণি', [['লিখিত', ['b1', 'b2']]], 'locked');
}
