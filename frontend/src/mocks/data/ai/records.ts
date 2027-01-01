import type {
  AiFigure,
  AiInsight,
  AiInsights,
  AiSource,
  AiSuggestion,
  AiSupport,
  ExamResults,
  LocalizedText,
  Session,
} from '@/api/types';
import { addDays, daysBetween, weekdayOf } from '@/shared/school-time';
import { inBoth } from '../../fixtures/ai/writing';
import { today } from '../../clock';
import { absentInARow, summaryOf } from '../attendance-reports';
import { approvedOf, progressOf } from '../curriculum';
import { resultsView } from '../exam-results';
import { examBy, registersOf } from '../examinations';
import { followUpOf, workRoster } from '../follow-up';
import { reachesCourse, sectionBy, sectionRef, subjectRef } from '../schedule';
import type { Dataset, HomeworkRow } from '../types';

/**
 * What the records of a class say, by rules somebody can check with a pencil. Each finding names
 * its period, the records behind it and how many there were. No rule looks at discipline, health
 * or family, none compares students with each other, and none decides anything.
 *
 * The limits of the rules, in one place:
 */
export const rules = {
  /** Points the attendance has to move before it is mentioned. */
  attendanceChange: 3,
  /** Points a weekday has to lie below the rest, over at least this many of those days. */
  weekdayGap: 5,
  weekdayDays: 2,
  /** Average marks below this are worth a look. */
  lowSubject: 50,
  /** Points the average of a subject has to move between two examinations. */
  resultsChange: 5,
  /** Less homework done than this is worth a talk. */
  homework: 75,
  /** Points behind the plan of the syllabus. */
  syllabusGap: 5,
  /** For one student: days away, days in a row, pieces of work, marks and points. */
  daysAway: 3,
  daysInARow: 2,
  missingWork: 1,
  practiceBelow: 50,
  studentChange: 10,
} as const;

const one = (value: number) => Math.round(value * 10) / 10;
const both = (write: Parameters<typeof inBoth>[0]) => inBoth(write);

export const sourceNames: Record<AiSource['kind'], LocalizedText> = {
  attendance_registers: { en: 'Submitted attendance registers', bn: 'জমা দেওয়া হাজিরা খাতা' },
  published_results: { en: 'Published results', bn: 'প্রকাশিত ফলাফল' },
  homework_marks: { en: 'Homework that was marked', bn: 'দেখা বাড়ির কাজ' },
  syllabus_progress: { en: 'Syllabus progress', bn: 'পাঠ্যসূচির অগ্রগতি' },
  marks_registers: { en: 'Marks registers', bn: 'নম্বর খাতা' },
  achievements: { en: 'Recorded achievements', bn: 'লিপিবদ্ধ অর্জন' },
  approvals: { en: 'General approvals', bn: 'সাধারণ অনুমোদন' },
  requisitions: { en: 'Purchase requests', bn: 'ক্রয়ের চাহিদা' },
  purchase_orders: { en: 'Purchase orders', bn: 'ক্রয়াদেশ' },
};
export const sourceOf = (
  kind: AiSource['kind'],
  count: number,
  from: string | null = null,
  to: string | null = null,
  label?: LocalizedText,
): AiSource => ({ kind, count, from, to, label: label ?? sourceNames[kind] });

export const figure = (
  en: string,
  bn: string,
  value: number | null,
  unit: AiFigure['unit'] = 'percent',
): AiFigure => ({ label: { en, bn }, value, unit });

/** Examinations whose results are out for this section, the newest first. Nothing else counts. */
export function publishedFor(data: Dataset, session: Session, sectionId: string, until: string) {
  if (!reachesCourse(session, 'results.view', sectionBy(data, sectionId))) return [];
  return data.exams
    .flatMap((row) => {
      const version = row.results.at(-1);
      const shown =
        version &&
        !row.cancelled &&
        version.publishedAt.slice(0, 10) <= until &&
        version.config.sectionIds.includes(sectionId);
      return shown ? [{ row, version }] : [];
    })
    .sort((a, b) => b.version.publishedAt.localeCompare(a.version.publishedAt))
    .map(({ row, version }) => ({
      name: version.config.name,
      publishedOn: version.publishedAt.slice(0, 10),
      results: resultsView(data, session, row, version, sectionId),
    }));
}

/** Homework of the period that the students could see, for the subjects this person teaches. */
export const homeworkFor = (
  data: Dataset,
  session: Session,
  sectionId: string,
  from: string,
  to: string,
  subjectId?: string,
) =>
  data.homework.filter(
    (row) =>
      row.sectionId === sectionId &&
      row.status === 'published' &&
      (!subjectId || row.subjectId === subjectId) &&
      row.dueOn >= from &&
      row.dueOn <= to &&
      // Marks of single students are only for whoever teaches the subject, here as anywhere.
      reachesCourse(session, 'planning.manage', sectionBy(data, sectionId), row.subjectId),
  );

const markOf = (data: Dataset, work: HomeworkRow, studentId: string) =>
  followUpOf(data, work.id)?.marks.find((item) => item.studentId === studentId)?.mark ?? 'pending';

const averageOf = (results: ExamResults, subjectId: string) =>
  results.subjects.find((item) => item.subject.id === subjectId)?.averagePercent ?? null;

const weekdays: LocalizedText[] = [
  { en: 'Sundays', bn: 'রবিবার' },
  { en: 'Mondays', bn: 'সোমবার' },
  { en: 'Tuesdays', bn: 'মঙ্গলবার' },
  { en: 'Wednesdays', bn: 'বুধবার' },
  { en: 'Thursdays', bn: 'বৃহস্পতিবার' },
  { en: 'Fridays', bn: 'শুক্রবার' },
  { en: 'Saturdays', bn: 'শনিবার' },
];

interface Place {
  sectionId: string;
  subjectId: string | null;
  from: string;
  to: string;
}

export function insightsOf(data: Dataset, session: Session, place: Place): AiInsights {
  const { sectionId, subjectId, from, to } = place;
  const found: AiInsight[] = [];
  const add = (insight: Omit<AiInsight, 'id'>) =>
    found.push({ id: `${insight.rule}-${found.length + 1}`, ...insight });
  const section = sectionBy(data, sectionId)!;

  /* Attendance */
  const now = summaryOf(data, { sectionId, subjectId, from, to });
  const length = daysBetween(from, to).length;
  const before = summaryOf(data, {
    sectionId,
    subjectId,
    from: addDays(from, -length),
    to: addDays(from, -1),
  });
  const registers = [sourceOf('attendance_registers', now.days.length, from, to)];
  const [percent, earlier] = [now.tally.percent, before.tally.percent];
  if (percent !== null) {
    const gap = one(percent - now.targetPercent);
    add({
      rule: 'attendance_target',
      tone: gap < 0 ? 'attention' : 'steady',
      title:
        gap < 0
          ? { en: 'Attendance is below the target', bn: 'উপস্থিতি লক্ষ্যমাত্রার নিচে' }
          : { en: 'Attendance meets the target', bn: 'উপস্থিতি লক্ষ্যমাত্রা পূরণ করেছে' },
      explanation: both(({ t, n }) =>
        t(
          `${n(now.tally.attended)} of ${n(now.tally.counted)} counted attendances in this period. The school aims at ${n(now.targetPercent)}%.`,
          `এই সময়ে গণনাযোগ্য ${n(now.tally.counted)}টি হাজিরার মধ্যে ${n(now.tally.attended)}টিতে উপস্থিত। স্কুলের লক্ষ্য ${n(now.targetPercent)}%।`,
        ),
      ),
      from,
      to,
      figures: [
        figure('Attendance', 'উপস্থিতি', percent),
        figure('Target', 'লক্ষ্যমাত্রা', now.targetPercent),
      ],
      sources: registers,
    });
  }
  if (
    percent !== null &&
    earlier !== null &&
    Math.abs(percent - earlier) >= rules.attendanceChange
  ) {
    const up = percent > earlier;
    add({
      rule: 'attendance_change',
      tone: up ? 'positive' : 'attention',
      title: up
        ? { en: 'Attendance has risen', bn: 'উপস্থিতি বেড়েছে' }
        : { en: 'Attendance has fallen', bn: 'উপস্থিতি কমেছে' },
      explanation: both(({ t, n }) =>
        t(
          `Compared with the ${n(length)} days before, it moved by ${n(Math.abs(one(percent - earlier)))} points. The rule mentions a change of ${n(rules.attendanceChange)} points or more.`,
          `আগের ${n(length)} দিনের তুলনায় ${n(Math.abs(one(percent - earlier)))} পয়েন্ট বদলেছে। ${n(rules.attendanceChange)} পয়েন্ট বা তার বেশি বদলালে এটি দেখানো হয়।`,
        ),
      ),
      from: before.from,
      to,
      figures: [
        figure('This period', 'এই সময়', percent),
        figure('Period before', 'আগের সময়', earlier),
      ],
      sources: [
        ...registers,
        sourceOf('attendance_registers', before.days.length, before.from, before.to),
      ],
    });
  }
  const perWeekday = new Map<number, { attended: number; counted: number; days: number }>();
  for (const { date, tally } of now.days) {
    const day = weekdayOf(date);
    const sum = perWeekday.get(day) ?? { attended: 0, counted: 0, days: 0 };
    perWeekday.set(day, {
      attended: sum.attended + tally.attended,
      counted: sum.counted + tally.counted,
      days: sum.days + 1,
    });
  }
  const lowest = [...perWeekday]
    .filter(([, sum]) => sum.days >= rules.weekdayDays && sum.counted > 0)
    .map(([day, sum]) => ({
      day,
      days: sum.days,
      percent: one((sum.attended / sum.counted) * 100),
    }))
    .sort((a, b) => a.percent - b.percent)[0];
  if (lowest && percent !== null && percent - lowest.percent >= rules.weekdayGap) {
    const name = weekdays[lowest.day]!;
    add({
      rule: 'weekday_pattern',
      tone: 'attention',
      title: {
        en: `Fewer students come on ${name.en}`,
        bn: `${name.bn}ে উপস্থিতি কম`,
      },
      explanation: both(({ t, n }) =>
        t(
          `Over ${n(lowest.days)} ${name.en} the attendance was ${n(lowest.percent)}%, and ${n(percent)}% over the whole period. The records do not say why.`,
          `${n(lowest.days)}টি ${name.bn}ে উপস্থিতি ${n(lowest.percent)}%, পুরো সময়ে ${n(percent)}%। কারণ রেকর্ডে নেই।`,
        ),
      ),
      from,
      to,
      figures: [
        figure(name.en, name.bn, lowest.percent),
        figure('Whole period', 'পুরো সময়', percent),
      ],
      sources: registers,
    });
  }

  /* Published results */
  const exams = publishedFor(data, session, sectionId, to);
  const [newest, previous] = exams;
  const subjects = (newest?.results.subjects ?? []).flatMap((item) =>
    item.averagePercent !== null && (!subjectId || item.subject.id === subjectId)
      ? [{ subject: item.subject, percent: item.averagePercent, passed: item.passed }]
      : [],
  );
  if (newest && subjects.length > 0) {
    const published = [
      sourceOf(
        'published_results',
        newest.results.students.length,
        null,
        newest.publishedOn,
        newest.name,
      ),
    ];
    const low = subjects.filter((item) => item.percent < rules.lowSubject);
    add({
      rule: 'subject_results',
      tone: low.length > 0 ? 'attention' : 'steady',
      title:
        low.length > 0
          ? { en: 'Some subjects need more practice', bn: 'কিছু বিষয়ে আরও অনুশীলন দরকার' }
          : { en: 'No subject average is low', bn: 'কোনো বিষয়ের গড় কম নয়' },
      explanation: both(({ t, n }) =>
        t(
          `Class averages of the last published examination. The rule looks for averages below ${n(rules.lowSubject)}%.`,
          `সর্বশেষ প্রকাশিত পরীক্ষার শ্রেণি গড়। ${n(rules.lowSubject)}% এর নিচের গড় খোঁজা হয়।`,
        ),
      ),
      from: newest.publishedOn,
      to: newest.publishedOn,
      figures: subjects.map((item) =>
        figure(item.subject.name.en, item.subject.name.bn, item.percent),
      ),
      sources: published,
    });
    for (const item of subjects) {
      const was = previous ? averageOf(previous.results, item.subject.id) : null;
      if (was === null || Math.abs(item.percent - was) < rules.resultsChange) continue;
      const up = item.percent > was;
      const name = item.subject.name;
      add({
        rule: 'results_change',
        tone: up ? 'positive' : 'attention',
        title: up
          ? { en: `${name.en}: the average has risen`, bn: `${name.bn}: গড় বেড়েছে` }
          : { en: `${name.en}: the average has fallen`, bn: `${name.bn}: গড় কমেছে` },
        explanation: both(({ t, n }) =>
          t(
            `From ${n(was)}% to ${n(item.percent)}%. The two examinations may differ in length and difficulty, so look at the papers as well.`,
            `${n(was)}% থেকে ${n(item.percent)}%। দুই পরীক্ষার দৈর্ঘ্য ও কাঠিন্য আলাদা হতে পারে, তাই প্রশ্নপত্রও দেখুন।`,
          ),
        ),
        from: previous!.publishedOn,
        to: newest.publishedOn,
        figures: [
          figure(newest.name.en, newest.name.bn, item.percent),
          figure(previous!.name.en, previous!.name.bn, was),
        ],
        sources: [
          ...published,
          sourceOf(
            'published_results',
            previous!.results.students.length,
            null,
            previous!.publishedOn,
            previous!.name,
          ),
        ],
      });
    }
  }

  /* Homework */
  const works = homeworkFor(data, session, sectionId, from, to, subjectId ?? undefined).filter(
    (row) => followUpOf(data, row.id),
  );
  const marks = works.flatMap((row) =>
    followUpOf(data, row.id)!.marks.filter(({ mark }) => mark === 'done' || mark === 'not_done'),
  );
  if (marks.length > 0) {
    const done = marks.filter(({ mark }) => mark === 'done').length;
    const share = one((done / marks.length) * 100);
    add({
      rule: 'homework_completion',
      tone: share < rules.homework ? 'attention' : 'steady',
      title:
        share < rules.homework
          ? { en: 'Homework is often open', bn: 'বাড়ির কাজ প্রায়ই বাকি থাকে' }
          : { en: 'Most homework is done', bn: 'বেশির ভাগ বাড়ির কাজ হয়েছে' },
      explanation: both(({ t, n }) =>
        t(
          `${n(done)} of ${n(marks.length)} marked pieces were done. Work that nobody has looked at yet does not count.`,
          `দেখা ${n(marks.length)}টি কাজের মধ্যে ${n(done)}টি হয়েছে। এখনো না দেখা কাজ গণনায় নেই।`,
        ),
      ),
      from,
      to,
      figures: [figure('Done', 'সম্পন্ন', share)],
      sources: [sourceOf('homework_marks', works.length, from, to)],
    });
  }

  /* Syllabus */
  const course = { yearId: section.yearId, classId: section.classId };
  const syllabuses = data.subjects
    .filter((row) => !subjectId || row.id === subjectId)
    .filter((row) => reachesCourse(session, 'curriculum.view', section, row.id))
    .flatMap((row) => {
      const approved = approvedOf(data, { ...course, subjectId: row.id });
      return approved
        ? [
            {
              subject: row,
              chapters: approved.chapters.length,
              progress: progressOf(data, sectionId, approved.chapters),
            },
          ]
        : [];
    });
  for (const { subject, chapters, progress } of syllabuses) {
    if (progress.percent + rules.syllabusGap > progress.expected) continue;
    add({
      rule: 'syllabus_pace',
      tone: 'attention',
      title: {
        en: `${subject.name.en}: behind the syllabus plan`,
        bn: `${subject.name.bn}: পাঠ্যসূচির পরিকল্পনার চেয়ে পিছিয়ে`,
      },
      explanation: both(({ t, n }) =>
        t(
          `${n(progress.percent)}% of the planned lessons are taught, and ${n(progress.expected)}% were due by today. Chapters behind: ${n(progress.behind)}.`,
          `পরিকল্পিত পাঠের ${n(progress.percent)}% হয়েছে, আজ পর্যন্ত হওয়ার কথা ${n(progress.expected)}%। পিছিয়ে থাকা অধ্যায়: ${n(progress.behind)}।`,
        ),
      ),
      from: data.years.find((row) => row.id === section.yearId)?.startsOn ?? from,
      to: today(),
      figures: [
        figure('Taught', 'পড়ানো হয়েছে', progress.percent),
        figure('Planned by today', 'আজ পর্যন্ত পরিকল্পিত', progress.expected),
      ],
      sources: [sourceOf('syllabus_progress', chapters, null, today())],
    });
  }

  /* Marks that are still being entered */
  const open = data.exams
    .filter((row) => !row.cancelled && row.results.length === 0 && row.schedules.length > 0)
    .flatMap((row) =>
      registersOf(data, row.id).filter((item) => {
        const subject = examBy(data, row.id)?.config.subjects.find(
          ({ id }) => id === item.examSubjectId,
        );
        return (
          item.sectionId === sectionId &&
          subject !== undefined &&
          (!subjectId || subject.subjectId === subjectId) &&
          reachesCourse(session, 'marks.enter', section, subject.subjectId)
        );
      }),
    );
  const waiting = open.filter((item) => ['not_started', 'draft'].includes(item.state)).length;
  if (waiting > 0) {
    add({
      rule: 'marks_progress',
      tone: 'attention',
      title: { en: 'Marks are still to be entered', bn: 'নম্বর দেওয়া এখনো বাকি' },
      explanation: both(({ t, n }) =>
        t(
          `${n(waiting)} of ${n(open.length)} marks registers of this section have not been handed in yet.`,
          `এই শাখার ${n(open.length)}টি নম্বর খাতার মধ্যে ${n(waiting)}টি এখনো জমা হয়নি।`,
        ),
      ),
      from: to,
      to,
      figures: [figure('Not handed in', 'জমা হয়নি', waiting, 'count')],
      sources: [sourceOf('marks_registers', open.length)],
    });
  }

  return {
    section: sectionRef(data, sectionId),
    subject: subjectId ? subjectRef(data, subjectId) : null,
    from,
    to,
    insights: found,
    trend: now.days.map(({ date, tally }) => ({ date, percent: tally.percent })),
    subjects: subjects.map(({ subject, percent: value }) => ({ subject, percent: value })),
  };
}

/* -------------------------------------------------------------- Support */

/**
 * Ideas for helping one student. Each says what was counted, and that somebody has to look. They
 * come in the order of the class list, and a student without one is simply not mentioned.
 */
export function supportOf(
  data: Dataset,
  session: Session,
  { sectionId, from, to }: Omit<Place, 'subjectId'>,
): AiSupport {
  const attendance = summaryOf(data, { sectionId, subjectId: null, from, to });
  const registers = attendance.days.length;
  const [newest, previous] = publishedFor(data, session, sectionId, to);
  const works = homeworkFor(data, session, sectionId, from, to);

  const students = attendance.students
    .filter((row) => row.active)
    .map(({ student, tally }) => {
      const suggestions: AiSuggestion[] = [];
      const row = absentInARow(data, sectionId, student.id, from);
      if (tally.absent >= rules.daysAway || row >= rules.daysInARow) {
        suggestions.push({
          rule: 'absences',
          title: { en: 'Ask how the student is doing', bn: 'শিক্ষার্থীর খোঁজ নিন' },
          evidence: both(({ t, n }) =>
            t(
              `Away on ${n(tally.absent)} of ${n(tally.counted)} counted days${row >= rules.daysInARow ? `, the last ${n(row)} in a row` : ''}.`,
              `গণনাযোগ্য ${n(tally.counted)} দিনের মধ্যে ${n(tally.absent)} দিন অনুপস্থিত${row >= rules.daysInARow ? `, শেষ ${n(row)} দিন একটানা` : ''}।`,
            ),
          ),
          suggestion: {
            en: 'A friendly talk may show what makes coming to school hard. Offer the notes of the missed lessons.',
            bn: 'আন্তরিক আলাপে বোঝা যেতে পারে স্কুলে আসতে কী সমস্যা হচ্ছে। বাদ পড়া পাঠের নোট দেওয়ার প্রস্তাব দিন।',
          },
          sources: [sourceOf('attendance_registers', registers, from, to)],
        });
      }
      const result = newest?.results.students.find((item) => item.student.id === student.id);
      const weak = (result?.subjects ?? []).filter(
        (item) => item.percent !== null && item.percent < rules.practiceBelow,
      );
      const examSource = newest
        ? [sourceOf('published_results', 1, null, newest.publishedOn, newest.name)]
        : [];
      if (weak.length > 0) {
        const names = (language: 'en' | 'bn') =>
          weak.map((item) => item.subject.name[language]).join(', ');
        suggestions.push({
          rule: 'practice',
          title: { en: 'Offer extra practice', bn: 'বাড়তি অনুশীলনের সুযোগ দিন' },
          evidence: both(({ language, t, n }) =>
            t(
              `Below ${n(rules.practiceBelow)}% in ${names(language)} in the last published examination.`,
              `সর্বশেষ প্রকাশিত পরীক্ষায় ${names(language)} বিষয়ে ${n(rules.practiceBelow)}% এর নিচে।`,
            ),
          ),
          suggestion: {
            en: 'A few short exercises with a worked example, and a second look at the corrected paper together.',
            bn: 'সমাধানসহ কয়েকটি ছোট অনুশীলনী এবং দেখা খাতাটি একসঙ্গে আবার দেখা।',
          },
          sources: examSource,
        });
      }
      const moved = (result?.subjects ?? []).flatMap((item) => {
        const was = previous?.results.students
          .find((other) => other.student.id === student.id)
          ?.subjects.find((other) => other.subject.id === item.subject.id)?.percent;
        if (item.percent === null || was === null || was === undefined) return [];
        const points = one(item.percent - was);
        return Math.abs(points) >= rules.studentChange ? [{ name: item.subject.name, points }] : [];
      });
      if (moved.length > 0 && previous && newest) {
        const say = (language: 'en' | 'bn', digits: (value: number) => string) =>
          moved
            .map(
              ({ name, points }) =>
                `${name[language]} ${points > 0 ? '+' : '−'}${digits(Math.abs(points))}`,
            )
            .join(', ');
        const onlyUp = moved.every(({ points }) => points > 0);
        suggestions.push({
          rule: 'result_change',
          title: onlyUp
            ? { en: 'Recognise the progress', bn: 'অগ্রগতির প্রশংসা করুন' }
            : { en: 'Talk about a recent change', bn: 'সাম্প্রতিক পরিবর্তন নিয়ে কথা বলুন' },
          evidence: both(({ language, t, n }) =>
            t(
              `Points between two published examinations: ${say(language, n)}.`,
              `দুটি প্রকাশিত পরীক্ষার মধ্যে পার্থক্য (পয়েন্ট): ${say(language, n)}।`,
            ),
          ),
          suggestion: onlyUp
            ? {
                en: 'Say what went well, so the student knows what to keep doing.',
                bn: 'কী ভালো হয়েছে বলুন, যাতে শিক্ষার্থী জানে কী চালিয়ে যেতে হবে।',
              }
            : {
                en: 'Ask what was different this time. One examination says little by itself.',
                bn: 'এবার কী আলাদা ছিল জানতে চান। একটি পরীক্ষা একা খুব বেশি কিছু বলে না।',
              },
          sources: [
            ...examSource,
            sourceOf('published_results', 1, null, previous.publishedOn, previous.name),
          ],
        });
      }
      const due = works.filter((work) =>
        workRoster(data, work).some((item) => item.studentId === student.id),
      );
      const open = due.filter((work) => markOf(data, work, student.id) === 'not_done').length;
      if (open >= rules.missingWork) {
        suggestions.push({
          rule: 'coursework',
          title: { en: 'Help to finish open work', bn: 'বাকি কাজ শেষ করতে সাহায্য করুন' },
          evidence: both(({ t, n }) =>
            t(
              `${n(open)} of ${n(due.length)} pieces of homework in your subject are not done.`,
              `আপনার বিষয়ের ${n(due.length)}টি বাড়ির কাজের মধ্যে ${n(open)}টি হয়নি।`,
            ),
          ),
          suggestion: {
            en: 'Agree on a new day, and ask whether the task was clear.',
            bn: 'নতুন একটি দিন ঠিক করুন এবং কাজটি বোঝা গিয়েছিল কি না জানতে চান।',
          },
          sources: [sourceOf('homework_marks', due.length, from, to)],
        });
      }
      const worries = suggestions.filter(
        (item) => !(item.rule === 'result_change' && item.title.en.startsWith('Recognise')),
      );
      if (worries.length >= 2) {
        suggestions.push({
          rule: 'guardian_talk',
          title: { en: 'Consider a talk with the guardian', bn: 'অভিভাবকের সঙ্গে আলাপের কথা ভাবুন' },
          evidence: both(({ t, n }) =>
            t(
              `${n(worries.length)} of the points above come together.`,
              `ওপরের ${n(worries.length)}টি বিষয় একসঙ্গে দেখা যাচ্ছে।`,
            ),
          ),
          suggestion: {
            en: 'Decide yourself whether a talk about progress would help. Nobody has been contacted.',
            bn: 'অগ্রগতি নিয়ে আলাপ সহায়ক হবে কি না নিজেই ঠিক করুন। কারও সঙ্গে যোগাযোগ করা হয়নি।',
          },
          sources: worries.flatMap((item) => item.sources),
        });
      }
      return { student: { id: student.id, name: student.name, roll: student.roll }, suggestions };
    })
    .filter((row) => row.suggestions.length > 0);
  return { section: sectionRef(data, sectionId), from, to, students };
}
