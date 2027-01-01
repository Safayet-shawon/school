import type {
  AiPaperConfig,
  AiPaperProblem,
  LocalizedText,
  QuestionContent,
  QuestionInput,
  QuestionKind,
} from '@/api/types';
import { addMarks, sameMarks } from '@/platform/ai/paper-plan';
import { english } from '../../fixtures/ai/english';
import { generalTemplates } from '../../fixtures/ai/general';
import { mathematics } from '../../fixtures/ai/mathematics';
import { physics } from '../../fixtures/ai/physics';
import type { Template, Written } from '../../fixtures/ai/templates';
import { inBoth, penOf, seedOf, shuffled, type Pen } from '../../fixtures/ai/writing';
import { approvedOf } from '../curriculum';
import { similarTo, wordsOnly } from '../exam-papers';
import { classRef } from '../students';
import { subjectRef } from '../schedule';
import type { Dataset } from '../types';
import type { AiItemRow, AiPaperContentRow, AiPaperDraftRow } from './types';

/**
 * Writes the questions of the demonstration. No model takes part: a request is turned into a
 * number, and the number picks templates. What a teacher typed is never read as an instruction.
 */
const banks: Record<string, readonly Template[]> = { mathematics, physics, english };
const levels = ['easy', 'medium', 'hard'] as const;

interface Chapter {
  id: string;
  title: LocalizedText;
  topics: { id: string; title: LocalizedText }[];
}

function templatesOf(chapter: Chapter): readonly Template[] {
  const [, subject, key] = /^chapter-([a-z]+)-c\d+-([a-z]+)$/.exec(chapter.id) ?? [];
  const own = (banks[subject ?? ''] ?? []).filter((item) => item.chapter === key);
  return own.length > 0
    ? own
    : generalTemplates(
        chapter.id,
        chapter.title,
        chapter.topics.map(({ title }) => title),
      );
}

/** Whether the demonstration knows practical work for any of these chapters. */
export const hasPractical = (chapters: readonly Chapter[]) =>
  chapters.some((chapter) => templatesOf(chapter).some((item) => item.kind === 'practical'));

export const syllabusOf = (data: Dataset, classId: string, subjectId: string, yearId: string) =>
  approvedOf(data, { yearId, classId, subjectId });

export function chaptersOf(
  data: Dataset,
  { classId, subjectId, chapterIds }: Pick<AiPaperConfig, 'classId' | 'subjectId' | 'chapterIds'>,
) {
  const years = data.years.filter((year) => year.status === 'active').map((year) => year.id);
  const approved = years.flatMap(
    (yearId) => syllabusOf(data, classId, subjectId, yearId)?.chapters ?? [],
  );
  return chapterIds.flatMap((id) => approved.find((chapter) => chapter.id === id) ?? []);
}

/** How many different questions of a kind exist, so that an impossible wish is told at once. */
export const capacityOf = (chapters: readonly Chapter[], kind: QuestionKind) =>
  chapters
    .flatMap((chapter) => templatesOf(chapter))
    .filter((item) => item.kind === kind)
    .reduce((total, item) => total + item.most, 0);

/* --------------------------------------------------------------- Marking */

const halves = (value: number) => Math.round(value * 2) / 2;

function guidelineOf(kind: QuestionKind, marks: number, { t, n }: Pen) {
  const rest = (...taken: number[]) =>
    Number((marks - taken.reduce((a, b) => a + b, 0)).toFixed(2));
  if (kind === 'mcq') {
    return t(
      `${n(marks)} for the right option, nothing for any other.`,
      `সঠিক উত্তরে ${n(marks)}, অন্য উত্তরে শূন্য।`,
    );
  }
  if (kind === 'short') {
    const method = halves(marks / 2);
    return t(
      `Method ${n(method)}, answer with its unit ${n(rest(method))}.`,
      `পদ্ধতি ${n(method)}, এককসহ উত্তর ${n(rest(method))}।`,
    );
  }
  if (kind === 'creative') {
    const [a, b, c] = [halves(marks * 0.1), halves(marks * 0.2), halves(marks * 0.3)];
    return t(
      `(a) ${n(a)}, (b) ${n(b)}, (c) ${n(c)}, (d) ${n(rest(a, b, c))}.`,
      `(ক) ${n(a)}, (খ) ${n(b)}, (গ) ${n(c)}, (ঘ) ${n(rest(a, b, c))}।`,
    );
  }
  const [first, middle] = [halves(marks * 0.25), halves(marks * 0.5)];
  return kind === 'practical'
    ? t(
        `Setting up ${n(first)}, readings ${n(middle)}, result ${n(rest(first, middle))}.`,
        `প্রস্তুতি ${n(first)}, পাঠ নেওয়া ${n(middle)}, ফলাফল ${n(rest(first, middle))}।`,
      )
    : t(
        `Beginning ${n(first)}, working ${n(middle)}, conclusion ${n(rest(first, middle))}.`,
        `শুরু ${n(first)}, ধাপসমূহ ${n(middle)}, সিদ্ধান্ত ${n(rest(first, middle))}।`,
      );
}

/* --------------------------------------------------------------- Writing */

interface Wish {
  kind: QuestionKind;
  marks: number;
  level: 0 | 1 | 2;
  language: AiPaperConfig['language'];
}

interface Candidate {
  chapter: Chapter;
  template: Template;
  n: number;
}

/** Every question of a kind these chapters can give, in an order that depends on the seed. */
function candidatesFor(chapters: readonly Chapter[], kind: QuestionKind, seed: number) {
  const perChapter = chapters.map((chapter, index) => {
    const own = templatesOf(chapter).filter((item) => item.kind === kind);
    const all = own.flatMap((template) =>
      Array.from({ length: template.most }, (_, n): Candidate => ({ chapter, template, n: n + 1 })),
    );
    return shuffled(all, seed + index * 7919);
  });
  const longest = Math.max(0, ...perChapter.map((items) => items.length));
  // One of each chapter in turn, so that every chosen chapter is asked about.
  return Array.from({ length: longest }, (_, index) =>
    perChapter.flatMap((items) => items[index] ?? []),
  ).flat();
}

function itemFrom(
  { chapter, template, n }: Candidate,
  written: Written,
  { kind, marks, level, language }: Wish,
  seed: number,
): Omit<AiItemRow, 'id' | 'origin'> {
  const options = written.options ?? [];
  const order = shuffled(
    options.map((_, index) => index),
    seedOf(`${written.text}${seed}`) + n,
  );
  return {
    kind,
    chapterId: chapter.id,
    topic: (chapter.topics[template.topic]?.title ?? chapter.title)[language],
    difficulty: levels[level],
    marks,
    text: written.text,
    options: order.map((index) => options[index]!),
    correct: options.length > 0 ? order.indexOf(0) : null,
    answer: written.answer,
    guideline: guidelineOf(kind, marks, penOf(language)),
  };
}

/** The next question nobody has used yet, or nothing when there is no other. */
function nextQuestion(
  candidates: Iterator<Candidate>,
  used: Set<string>,
  wish: Wish,
  seed: number,
) {
  for (let step = candidates.next(); !step.done; step = candidates.next()) {
    const written = step.value.template.write(step.value.n, wish.level, penOf(wish.language));
    const words = wordsOnly(written.text);
    if (used.has(words)) continue;
    used.add(words);
    return itemFrom(step.value, written, wish, seed);
  }
  return undefined;
}

const kindTitles: Record<QuestionKind, LocalizedText> = {
  mcq: { en: 'Multiple choice', bn: 'বহুনির্বাচনি প্রশ্ন' },
  short: { en: 'Short questions', bn: 'সংক্ষিপ্ত প্রশ্ন' },
  descriptive: { en: 'Descriptive questions', bn: 'বর্ণনামূলক প্রশ্ন' },
  creative: { en: 'Creative questions', bn: 'সৃজনশীল প্রশ্ন' },
  practical: { en: 'Practical work', bn: 'ব্যবহারিক' },
};
const purposes: Record<AiPaperConfig['purpose'], LocalizedText> = {
  class_test: { en: 'Class test', bn: 'শ্রেণি পরীক্ষা' },
  model_test: { en: 'Model test', bn: 'মডেল টেস্ট' },
  assessment: { en: 'Assessment', bn: 'মূল্যায়ন' },
  examination: { en: 'Examination', bn: 'পরীক্ষা' },
};

export function paperTitle(data: Dataset, config: AiPaperConfig): LocalizedText {
  const purpose = purposes[config.purpose];
  const subject = subjectRef(data, config.subjectId).name;
  const level = classRef(data, config.classId).name;
  return {
    en: `${purpose.en}: ${subject.en}, ${level.en}`,
    bn: `${purpose.bn}: ${subject.bn}, ${level.bn}`,
  };
}

export function writePaper(data: Dataset, config: AiPaperConfig): AiPaperContentRow {
  const seed = seedOf(JSON.stringify(config));
  const chapters = chaptersOf(data, config);
  const used = new Set<string>();
  const mixed = config.difficulty === 'mixed';
  const sections = config.parts.map(({ kind, count, marksEach }, place) => {
    const candidates = candidatesFor(chapters, kind, seed + place)[Symbol.iterator]();
    const items = Array.from({ length: count }, (_, index): AiItemRow[] => {
      const level = mixed
        ? index % 3
        : levels.indexOf(config.difficulty as (typeof levels)[number]);
      const wish: Wish = {
        kind,
        marks: marksEach,
        level: level as Wish['level'],
        language: config.language,
      };
      const item = nextQuestion(candidates, used, wish, seed);
      return item ? [{ ...item, id: `${kind}-${index + 1}`, origin: 'generated' }] : [];
    }).flat();
    return {
      id: `part-${place + 1}`,
      title: kindTitles[kind][config.language],
      instructions: inBoth(({ t, n }) =>
        t(
          `Answer all questions. Each carries ${n(marksEach)} ${marksEach === 1 ? 'mark' : 'marks'}.`,
          `সব প্রশ্নের উত্তর দাও। প্রতিটির মান ${n(marksEach)}।`,
        ),
      )[config.language],
      items,
    };
  });
  return {
    title: paperTitle(data, config)[config.language].slice(0, 120),
    minutes: config.minutes,
    instructions: config.instructions.trim(),
    sections,
  };
}

export const itemsOf = (content: AiPaperContentRow) =>
  content.sections.flatMap((section) => section.items);

/** One question written again: the same place, kind, marks and level, and other words. */
export function anotherQuestion(
  data: Dataset,
  draft: AiPaperDraftRow,
  itemId: string,
): AiItemRow | undefined {
  const item = itemsOf(draft.content).find((row) => row.id === itemId);
  if (!item) return undefined;
  const chosen = chaptersOf(data, draft.config);
  const own = chosen.filter((chapter) => chapter.id === item.chapterId);
  // Nothing that is in the draft, and nothing that was in it before.
  const used = new Set(
    [draft.content, ...draft.versions.map((version) => version.content)]
      .flatMap(itemsOf)
      .map(({ text }) => wordsOnly(text)),
  );
  const seed = seedOf(`${draft.id}${itemId}${draft.rounds}`);
  const wish: Wish = {
    kind: item.kind,
    marks: item.marks,
    level: levels.indexOf(item.difficulty) as Wish['level'],
    language: draft.config.language,
  };
  for (const chapters of [own, chosen]) {
    const found = nextQuestion(
      candidatesFor(chapters, item.kind, seed)[Symbol.iterator](),
      used,
      wish,
      seed,
    );
    if (found) return { ...found, id: item.id, origin: 'regenerated' };
  }
  return undefined;
}

/* -------------------------------------------------------------- Checking */

export const marksOfDraft = (content: AiPaperContentRow) =>
  addMarks(itemsOf(content).map(({ marks }) => marks));

export const contentOfItem = (
  config: Pick<AiPaperConfig, 'subjectId' | 'classId'>,
  item: AiItemRow,
): QuestionContent => ({
  subjectId: config.subjectId,
  classId: config.classId,
  chapterId: item.chapterId,
  topic: item.topic,
  kind: item.kind,
  marks: item.marks,
  difficulty: item.difficulty,
  text: item.text,
  options: item.options.map((text, index) => ({ text, correct: index === item.correct })),
  answer: item.answer,
  guideline: item.guideline,
});

export const questionInputOf = (
  config: AiPaperConfig,
  item: AiItemRow,
  submissionKey: string,
): QuestionInput => ({ submissionKey, ...contentOfItem(config, item) });

export const isAnswered = (item: AiItemRow) =>
  item.kind === 'mcq' ? item.correct !== null : Boolean(item.answer.trim());

export function draftProblems(data: Dataset, draft: AiPaperDraftRow): AiPaperProblem[] {
  const found: AiPaperProblem[] = [];
  const add = (
    code: AiPaperProblem['code'],
    severity: AiPaperProblem['severity'],
    sectionId: string | null = null,
    itemId: string | null = null,
  ) => found.push({ code, severity, sectionId, itemId });
  if (!sameMarks(marksOfDraft(draft.content), draft.config.totalMarks)) {
    add('marks_differ', 'blocking');
  }
  const seen = new Set<string>();
  for (const section of draft.content.sections) {
    if (section.items.length === 0) add('empty_section', 'blocking', section.id);
    for (const item of section.items) {
      const words = wordsOnly(item.text);
      if (seen.has(words)) add('same_words', 'blocking', section.id, item.id);
      seen.add(words);
      if (item.kind === 'mcq') {
        if (item.options.length < 2) add('few_options', 'blocking', section.id, item.id);
        if (new Set(item.options.map(wordsOnly)).size < item.options.length) {
          const same = new Set(item.options.map((text) => text.trim().toLowerCase())).size;
          if (same < item.options.length) add('same_options', 'blocking', section.id, item.id);
        }
      } else if (item.options.length > 0) {
        add('options_not_allowed', 'blocking', section.id, item.id);
      }
      if (!isAnswered(item)) add('answer_missing', 'blocking', section.id, item.id);
      const known = similarTo(data, contentOfItem(draft.config, item), draft.questionIds[item.id]);
      if (known.length > 0) add('in_bank', 'warning', section.id, item.id);
    }
  }
  return found;
}
