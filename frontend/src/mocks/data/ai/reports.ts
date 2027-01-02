import type { AiFigure, AiReportConfig, AiReportSection, AiSource, Session } from '@/api/types';
import { periodOf } from '@/shared/attendance/period';
import { today } from '../../clock';
import { inBoth } from '../../fixtures/ai/writing';
import { attendanceOfStudent } from '../attendance-reports';
import { followUpOf } from '../follow-up';
import { roleIsOpen } from '../modules';
import { sectionBy, sectionRef } from '../schedule';
import { studentName } from '../students';
import type { Dataset } from '../types';
import { reaches } from './access';
import { figure, homeworkFor, publishedFor, rules, sourceOf } from './records';

/**
 * A report for the family of one student, from that student's own records. Results count only once
 * they are published. Discipline, health, other students and notes of the staff are never read.
 */
export interface ReportPlace {
  studentId: string;
  sectionId: string;
  from: string;
  to: string;
}

/** The week or the month of a day, and never a day that has not come yet. */
export function reportPeriod(data: Dataset, { period, on }: Pick<AiReportConfig, 'period' | 'on'>) {
  const { from, to } = periodOf(period, on, data.settings.preferences.weekStartsOn);
  return { from, to: to > today() ? today() : to };
}

/** As the figures beside the text are shown, so that both say the same. */
const oneDecimal = (percent: number) => Math.round(percent * 10) / 10;

export function reportFacts(data: Dataset, session: Session, place: ReportPlace) {
  const { studentId, sectionId, from, to } = place;
  const attendance = attendanceOfStudent(data, studentId, { from, to, subjectId: null });
  const exam = publishedFor(data, session, sectionId, to)
    .map((item) => ({
      ...item,
      result: item.results.students.find((row) => row.student.id === studentId),
    }))
    .find((item) => item.result);
  const subjects = (exam?.result?.subjects ?? []).flatMap((item) =>
    item.percent === null ? [] : [{ name: item.subject.name, percent: item.percent }],
  );
  const marks = homeworkFor(data, session, sectionId, from, to).flatMap((work) => {
    const mark = followUpOf(data, work.id)?.marks.find((row) => row.studentId === studentId)?.mark;
    return mark === 'done' || mark === 'not_done' ? [mark] : [];
  });
  const student = data.students.find((row) => row.id === studentId);
  const achievements = reaches(session, 'students.view', sectionBy(data, sectionId))
    ? (student?.achievements ?? []).filter(
        (row) => !row.withdrawnReason && row.awardedOn >= from && row.awardedOn <= to,
      )
    : [];
  const done = marks.filter((mark) => mark === 'done').length;

  const figures: AiFigure[] = [
    figure('Attendance', 'উপস্থিতি', attendance.tally.percent),
    figure('Days away', 'অনুপস্থিত দিন', attendance.tally.absent, 'count'),
    ...subjects.map((item) => figure(item.name.en, item.name.bn, item.percent)),
    ...(marks.length > 0
      ? [
          figure('Homework done', 'সম্পন্ন বাড়ির কাজ', done, 'count'),
          figure('Homework marked', 'দেখা বাড়ির কাজ', marks.length, 'count'),
        ]
      : []),
  ];
  const sources: AiSource[] = [
    // A register of a single lesson may exist without being counted. Only what was used is named.
    sourceOf(
      'attendance_registers',
      attendance.records.filter((row) => row.counted).length,
      from,
      to,
    ),
    ...(exam ? [sourceOf('published_results', 1, null, exam.publishedOn, exam.name)] : []),
    ...(marks.length > 0 ? [sourceOf('homework_marks', marks.length, from, to)] : []),
    ...(achievements.length > 0 ? [sourceOf('achievements', achievements.length, from, to)] : []),
  ];
  return {
    student,
    attendance: attendance.tally,
    exam,
    subjects,
    marks,
    done,
    achievements,
    figures,
    sources,
  };
}

export function writeReport(data: Dataset, session: Session, place: ReportPlace) {
  const facts = reportFacts(data, session, place);
  const { attendance, exam, subjects, marks, done, achievements } = facts;
  const name = facts.student ? studentName(data, facts.student) : { en: '', bn: '' };
  const section = sectionRef(data, place.sectionId).name;
  const weak = subjects.filter((item) => item.percent < rules.practiceBelow);
  const best = [...subjects].sort((a, b) => b.percent - a.percent)[0];
  const text = (key: AiReportSection['key'], write: Parameters<typeof inBoth>[0]) => ({
    key,
    text: inBoth(write),
  });
  const sections: AiReportSection[] = [
    text('summary', ({ t, language }) =>
      t(
        `This report tells how ${name[language]} of ${section[language]} got on at school in this period.`,
        `এই সময়ে ${section[language]}-এর ${name[language]} স্কুলে কেমন করেছে, এই প্রতিবেদনে তা জানানো হলো।`,
      ),
    ),
    text('attendance', ({ t, n }) =>
      attendance.percent === null
        ? t('No attendance was counted in this period.', 'এই সময়ে কোনো হাজিরা গণনা করা হয়নি।')
        : t(
            `Present on ${n(attendance.attended)} of ${n(attendance.counted)} counted days (${n(attendance.percent)}%). Days away: ${n(attendance.absent)}.`,
            `গণনাযোগ্য ${n(attendance.counted)} দিনের মধ্যে ${n(attendance.attended)} দিন উপস্থিত (${n(attendance.percent)}%)। অনুপস্থিত ${n(attendance.absent)} দিন।`,
          ),
    ),
    text('progress', ({ t, n, language }) =>
      exam && subjects.length > 0
        ? t(
            `${exam.name[language]}: ${subjects.map((item) => `${item.name[language]} ${n(oneDecimal(item.percent))}%`).join(', ')}.`,
            `${exam.name[language]}: ${subjects.map((item) => `${item.name[language]} ${n(oneDecimal(item.percent))}%`).join(', ')}।`,
          )
        : t('There are no published results yet.', 'এখনো কোনো ফলাফল প্রকাশিত হয়নি।'),
    ),
    text('homework', ({ t, n }) =>
      marks.length > 0
        ? t(
            `${n(done)} of ${n(marks.length)} marked pieces of homework were done.`,
            `দেখা ${n(marks.length)}টি বাড়ির কাজের মধ্যে ${n(done)}টি করা হয়েছে।`,
          )
        : t(
            'No homework was marked for this report.',
            'এই প্রতিবেদনের জন্য কোনো বাড়ির কাজ দেখা হয়নি।',
          ),
    ),
    ...(achievements.length > 0
      ? [
          text('achievements', ({ t, language }) =>
            t(
              `Congratulations on: ${achievements.map((row) => row.title[language]).join(', ')}.`,
              `অভিনন্দন: ${achievements.map((row) => row.title[language]).join(', ')}।`,
            ),
          ),
        ]
      : []),
    text('follow_up', ({ t, language }) => {
      const ideas = [
        ...(attendance.absent >= rules.daysAway
          ? [
              t(
                'Please tell us if something makes coming to school difficult.',
                'স্কুলে আসতে কোনো অসুবিধা থাকলে আমাদের জানান।',
              ),
            ]
          : []),
        ...(weak.length > 0
          ? [
              t(
                `A little practice at home helps in ${weak.map((item) => item.name[language]).join(', ')}.`,
                `বাড়িতে ${weak.map((item) => item.name[language]).join(', ')} বিষয়ে একটু অনুশীলন সহায়ক হবে।`,
              ),
            ]
          : []),
        ...(marks.length > done
          ? [t('Ask about homework that is still open.', 'বাকি থাকা বাড়ির কাজ সম্পর্কে জিজ্ঞাসা করুন।')]
          : []),
      ];
      return ideas.length > 0
        ? ideas.join(' ')
        : t(
            'Let your child tell you what was interesting at school.',
            'স্কুলে কী ভালো লেগেছে, সন্তানের কাছে শুনুন।',
          );
    }),
    text('comment', ({ t, language }) =>
      best
        ? t(
            `${name[language]} can build on the work in ${best.name[language]}. We look forward to the next weeks together.`,
            `${best.name[language]} বিষয়ের কাজ ${name[language]}-এর জন্য ভালো ভিত্তি। সামনের সপ্তাহগুলোতে একসঙ্গে এগিয়ে যেতে চাই।`,
          )
        : t(
            'We look forward to the next weeks together.',
            'সামনের সপ্তাহগুলোতে একসঙ্গে এগিয়ে যেতে চাই।',
          ),
    ),
  ];
  return { sections, figures: facts.figures, sources: facts.sources };
}

/** Guardians who would read it: a verified link to an account, and the module to read it in. */
export const readersOf = (data: Dataset, studentId: string) =>
  roleIsOpen(data, 'guardian')
    ? data.guardianLinks.filter(
        (row) => row.studentId === studentId && row.status === 'verified' && row.memberId !== null,
      ).length
    : 0;
