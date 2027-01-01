import type {
  AiLessonConfig,
  AiLessonContent,
  AiLessonDraft,
  LessonPlanInput,
  LocalizedText,
} from '@/api/types';
import { limits } from '@/shared/academic-planning/limits';
import { penOf, type Pen } from '../../fixtures/ai/writing';
import { approvedOf } from '../curriculum';
import { sectionBy } from '../schedule';
import type { Dataset } from '../types';
import type { AiLessonDraftRow } from './types';

/**
 * Puts a lesson plan together from the chapter, the time and the choices of the teacher. It is a
 * form that fills itself in, not a model. The teacher checks it, and the school's own lesson plans
 * keep their rules.
 */
export function chapterFor(
  data: Dataset,
  {
    sectionId,
    subjectId,
    chapterId,
  }: Pick<AiLessonConfig, 'sectionId' | 'subjectId' | 'chapterId'>,
) {
  const section = sectionBy(data, sectionId);
  if (!section) return undefined;
  return approvedOf(data, {
    yearId: section.yearId,
    classId: section.classId,
    subjectId,
  })?.chapters.find((chapter) => chapter.id === chapterId);
}

const fits = (text: string, most: number, shorter: string) =>
  text.length <= most ? text : shorter;

type Step = AiLessonContent['steps'][number];

/** Three steps for each way of teaching. The middle one is always the longest. */
function stepsOf(approach: AiLessonConfig['approach'], topic: string, { t }: Pen) {
  const step = (title: string, teacher: string, students: string): Omit<Step, 'minutes'> => ({
    title,
    teacher,
    students,
  });
  const about = { en: `“${topic}”`, bn: `“${topic}”` };
  const plans: Record<AiLessonConfig['approach'], Omit<Step, 'minutes'>[]> = {
    discussion: [
      step(
        t('Opening question', 'সূচনা প্রশ্ন'),
        t(
          `Asks an open question about ${about.en} and collects the answers on the board.`,
          `${about.bn} বিষয়ে একটি উন্মুক্ত প্রশ্ন করে উত্তরগুলো বোর্ডে লেখেন।`,
        ),
        t(
          'Say what they already know and listen to each other.',
          'যা জানে তা বলে এবং অন্যদের কথা শোনে।',
        ),
      ),
      step(
        t('Guided discussion', 'পরিচালিত আলোচনা'),
        t(
          'Leads from the answers to the main idea and writes the key words down.',
          'উত্তর থেকে মূল ধারণায় নিয়ে যান এবং মূল শব্দগুলো লেখেন।',
        ),
        t(
          'Give reasons, ask questions and compare two ideas.',
          'যুক্তি দেয়, প্রশ্ন করে এবং দুটি ধারণার তুলনা করে।',
        ),
      ),
      step(
        t('Summary in pairs', 'জোড়ায় সারাংশ'),
        t(
          'Goes from pair to pair and helps with the wording.',
          'জোড়ায় জোড়ায় গিয়ে ভাষায় সাহায্য করেন।',
        ),
        t(
          'Write the main idea in two sentences with a partner.',
          'সঙ্গীর সঙ্গে দুই বাক্যে মূল ধারণা লেখে।',
        ),
      ),
    ],
    inquiry: [
      step(
        t('A question to solve', 'সমাধানের প্রশ্ন'),
        t(
          `Shows a situation that has to do with ${about.en} and asks what could explain it.`,
          `${about.bn} সম্পর্কিত একটি পরিস্থিতি দেখিয়ে জানতে চান, এর ব্যাখ্যা কী হতে পারে।`,
        ),
        t('Write down what they expect, and why.', 'তাদের অনুমান ও কারণ লেখে।'),
      ),
      step(
        t('Finding out', 'অনুসন্ধান'),
        t(
          'Gives the material and asks helpful questions instead of answers.',
          'উপকরণ দেন এবং উত্তরের বদলে সহায়ক প্রশ্ন করেন।',
        ),
        t('Try, observe and record what happens in a table.', 'চেষ্টা করে, দেখে এবং ছকে লেখে।'),
      ),
      step(
        t('What we found', 'আমরা যা পেলাম'),
        t(
          'Collects the results and connects them with the correct term.',
          'ফলাফল সংগ্রহ করে সঠিক পরিভাষার সঙ্গে যুক্ত করেন।',
        ),
        t('Compare the result with what they expected.', 'ফলাফল অনুমানের সঙ্গে মিলিয়ে দেখে।'),
      ),
    ],
    group_work: [
      step(
        t('Forming groups', 'দল গঠন'),
        t(
          `Explains the task about ${about.en} and gives each member a role.`,
          `${about.bn} বিষয়ক কাজটি বুঝিয়ে প্রত্যেককে দায়িত্ব দেন।`,
        ),
        t('Read the task and agree who does what.', 'কাজটি পড়ে এবং কে কী করবে ঠিক করে।'),
      ),
      step(
        t('Work in groups', 'দলীয় কাজ'),
        t(
          'Visits every group and notes who needs help.',
          'প্রতিটি দলে যান এবং কার সাহায্য দরকার তা লিখে রাখেন।',
        ),
        t(
          'Solve the task together and prepare a short answer.',
          'একসঙ্গে কাজটি করে সংক্ষিপ্ত উত্তর তৈরি করে।',
        ),
      ),
      step(
        t('Presentation', 'উপস্থাপন'),
        t(
          'Asks each group for one result and adds what is missing.',
          'প্রতি দলের একটি ফলাফল শোনেন এবং বাকিটা যোগ করেন।',
        ),
        t(
          'Present, and ask one question to another group.',
          'উপস্থাপন করে এবং অন্য দলকে একটি প্রশ্ন করে।',
        ),
      ),
    ],
    demonstration: [
      step(
        t('Showing it once', 'একবার দেখানো'),
        t(
          `Shows one example of ${about.en} step by step and says each step aloud.`,
          `${about.bn} এর একটি উদাহরণ ধাপে ধাপে দেখান এবং প্রতিটি ধাপ বলেন।`,
        ),
        t('Watch, and write the steps down.', 'দেখে এবং ধাপগুলো লেখে।'),
      ),
      step(
        t('Doing it together', 'একসঙ্গে করা'),
        t(
          'Does a second example with the class and lets students name the next step.',
          'শ্রেণির সঙ্গে আরেকটি উদাহরণ করেন, শিক্ষার্থীরা পরের ধাপ বলে।',
        ),
        t('Name the next step and do it in the exercise book.', 'পরের ধাপ বলে এবং খাতায় করে।'),
      ),
      step(
        t('Doing it alone', 'নিজে করা'),
        t(
          'Watches the work and corrects one common mistake on the board.',
          'কাজ দেখেন এবং একটি সাধারণ ভুল বোর্ডে ঠিক করেন।',
        ),
        t('Solve a third example without help.', 'সাহায্য ছাড়া তৃতীয় উদাহরণটি করে।'),
      ),
    ],
    practice: [
      step(
        t('One worked example', 'একটি সমাধান'),
        t(
          `Goes through one example of ${about.en} with the class.`,
          `শ্রেণির সঙ্গে ${about.bn} এর একটি উদাহরণ করেন।`,
        ),
        t(
          'Explain in their own words why each step is right.',
          'প্রতিটি ধাপ কেন সঠিক তা নিজের ভাষায় বলে।',
        ),
      ),
      step(
        t('Exercises', 'অনুশীলনী'),
        t(
          'Gives exercises that grow harder and helps where it is needed.',
          'ক্রমশ কঠিন অনুশীলনী দেন এবং প্রয়োজনে সাহায্য করেন।',
        ),
        t('Work alone first, then compare with a partner.', 'প্রথমে একা করে, পরে সঙ্গীর সঙ্গে মেলায়।'),
      ),
      step(
        t('Looking at mistakes', 'ভুল থেকে শেখা'),
        t(
          'Shows two typical mistakes without naming anybody.',
          'কারও নাম না বলে দুটি সাধারণ ভুল দেখান।',
        ),
        t('Find the mistake and correct it.', 'ভুল খুঁজে ঠিক করে।'),
      ),
    ],
  };
  return plans[approach];
}

export function writeLesson(data: Dataset, config: AiLessonConfig, round: number): AiLessonContent {
  const pen = penOf(config.language);
  const { t, n } = pen;
  const say = (text: LocalizedText) => text[config.language];
  const chapter = chapterFor(data, config);
  const title = chapter ? say(chapter.title) : '';
  const topics = (chapter?.topics ?? [])
    .filter((topic) => config.topicIds.includes(topic.id))
    .map((topic) => say(topic.title));
  const topic = topics[round % Math.max(1, topics.length)] ?? title;

  // The beginning and the end take about a tenth each. The steps share the rest without a gap.
  const edge = Math.max(3, Math.round(config.minutes / 10));
  const rest = config.minutes - 2 * edge;
  const first = Math.round(rest * (round % 2 === 0 ? 0.3 : 0.25));
  const last = Math.round(rest * 0.25);
  const minutes = [first, rest - first - last, last];

  const checks: Record<AiLessonConfig['assessment'], string> = {
    oral_questions: t(
      `Ask ${n(4)} students one short question each about “${topic}”.`,
      `“${topic}” বিষয়ে ${n(4)} জন শিক্ষার্থীকে একটি করে ছোট প্রশ্ন করুন।`,
    ),
    exit_ticket: t(
      'Each student writes one thing learned and one open question on a slip of paper.',
      'প্রত্যেকে একটি কাগজে শেখা একটি কথা ও একটি প্রশ্ন লিখে দেয়।',
    ),
    short_quiz: t(
      `${n(5)} quick questions in the exercise book, checked together.`,
      `খাতায় ${n(5)}টি দ্রুত প্রশ্ন, একসঙ্গে মিলিয়ে দেখা।`,
    ),
    observation: t(
      'Note during the work who can do it alone and who needs another example.',
      'কাজের সময় লিখে রাখুন কে একা পারে এবং কার আরেকটি উদাহরণ দরকার।',
    ),
  };
  const homework: Record<AiLessonConfig['homework'], string> = {
    none: '',
    practice: t(
      `${n(3)} exercises about “${topic}”, and for those who like it one harder one.`,
      `“${topic}” বিষয়ে ${n(3)}টি অনুশীলনী, আগ্রহীদের জন্য একটি কঠিন প্রশ্ন।`,
    ),
    reading: t(
      `Read the pages about “${topic}” again and mark two places that are not clear.`,
      `“${topic}” অংশটি আবার পড়া এবং অস্পষ্ট দুটি জায়গা চিহ্নিত করা।`,
    ),
    project: t(
      `Find an example of “${topic}” at home or on the way to school and describe it on one page.`,
      `বাড়িতে বা স্কুলের পথে “${topic}” এর একটি উদাহরণ খুঁজে এক পৃষ্ঠায় বর্ণনা করা।`,
    ),
  };
  const openings = [
    t(
      `Repeats the last lesson with two questions and names today's topic: “${topic}”.`,
      `দুটি প্রশ্নে আগের পাঠ মনে করান এবং আজকের বিষয় বলেন: “${topic}”।`,
    ),
    t(
      `Starts with an everyday example of “${topic}” and lets the class guess the topic.`,
      `“${topic}” এর একটি দৈনন্দিন উদাহরণ দিয়ে শুরু করেন এবং শ্রেণিকে বিষয় অনুমান করতে দেন।`,
    ),
  ];
  return {
    title: fits(`${title}: ${topics.join(', ')}`, limits.name, title),
    objectives:
      config.objectives.trim() ||
      topics
        .slice(0, 4)
        .map((item) =>
          t(
            `Students can explain “${item}” and use it in an example.`,
            `শিক্ষার্থীরা “${item}” ব্যাখ্যা করতে এবং উদাহরণে ব্যবহার করতে পারবে।`,
          ),
        )
        .join('\n'),
    introduction: { minutes: edge, text: openings[round % 2]! },
    steps: stepsOf(config.approach, topic, pen).map((step, index) => ({
      ...step,
      minutes: minutes[index]!,
    })),
    assessment: { minutes: edge, text: checks[config.assessment] },
    materials:
      config.materials.trim() ||
      t('Board, exercise books, one prepared example.', 'বোর্ড, খাতা, একটি তৈরি উদাহরণ।'),
    support: t(
      'For those who need more time: a worked example to look at, and a partner. For those who finish early: explain the idea to somebody else.',
      'যাদের বেশি সময় দরকার: দেখার জন্য একটি সমাধান ও একজন সঙ্গী। যারা আগে শেষ করে: অন্য কাউকে ধারণাটি বোঝানো।',
    ),
    homework: homework[config.homework],
  };
}

export const minutesPlanned = ({ introduction, steps, assessment }: AiLessonContent) =>
  introduction.minutes +
  assessment.minutes +
  steps.reduce((total, step) => total + step.minutes, 0);

/** The draft in the words of an ordinary lesson plan. Nothing is cut: too long is told before. */
export function planFrom({ config, content }: Pick<AiLessonDraftRow, 'config' | 'content'>) {
  const { t, n } = penOf(config.language);
  const time = (minutes: number) => t(`${n(minutes)} min`, `${n(minutes)} মিনিট`);
  const activities = [
    `${t('Introduction', 'ভূমিকা')} (${time(content.introduction.minutes)}): ${content.introduction.text}`,
    ...content.steps.map(
      (step) =>
        `${step.title} (${time(step.minutes)})\n${t('Teacher', 'শিক্ষক')}: ${step.teacher}\n${t('Students', 'শিক্ষার্থী')}: ${step.students}`,
    ),
    `${t('Assessment', 'মূল্যায়ন')} (${time(content.assessment.minutes)}): ${content.assessment.text}`,
  ].join('\n\n');
  const notes = [
    content.support && `${t('Different needs', 'ভিন্ন চাহিদা')}: ${content.support}`,
    content.homework && `${t('Homework', 'বাড়ির কাজ')}: ${content.homework}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    title: content.title.trim(),
    sectionId: config.sectionId,
    subjectId: config.subjectId,
    teacherId: config.teacherId,
    date: config.date,
    lessonId: null,
    chapterId: config.chapterId,
    topicIds: config.topicIds,
    objectives: content.objectives,
    activities,
    materials: content.materials,
    durationMinutes: config.minutes,
    notes,
  } satisfies LessonPlanInput;
}

export function lessonProblems(draft: Pick<AiLessonDraftRow, 'config' | 'content'>) {
  const found: AiLessonDraft['problems'] = [];
  const plan = planFrom(draft);
  if (minutesPlanned(draft.content) !== draft.config.minutes) found.push('minutes_differ');
  if (!draft.content.objectives.trim()) found.push('no_objectives');
  if (plan.activities.length > limits.activities || plan.notes.length > limits.planNotes) {
    found.push('too_long');
  }
  return found;
}

/** Plans the same class already has for this subject on this day. They always stay as they are. */
export const plansThatDay = (
  data: Dataset,
  { sectionId, subjectId, date }: Pick<AiLessonConfig, 'sectionId' | 'subjectId' | 'date'>,
) =>
  data.lessonPlans.filter(
    (row) =>
      row.status !== 'archived' &&
      row.sectionId === sectionId &&
      row.subjectId === subjectId &&
      row.date === date,
  ).length;
