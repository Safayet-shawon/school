import type {
  AiAssistantAnswer,
  AiFigure,
  AiIntent,
  AiSource,
  LocalizedText,
  Permission,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { inBoth } from '../../fixtures/ai/writing';
import { summaryOf } from '../attendance-reports';
import { registersOf } from '../examinations';
import { sectionRef } from '../schedule';
import { classRef } from '../students';
import type { Dataset } from '../types';
import { reaches } from './access';
import { figure, sourceOf } from './records';

/**
 * The management assistant knows four questions. A question is matched with one of them by plain
 * words, and each has one function that reads records. Nothing in a question, and nothing in a
 * record, is carried out: there is no way from here to a change.
 */
const verbs =
  'approve|reject|pay|delete|remove|change|edit|update|set|increase|decrease|grant|give|publish|unpublish|send|execute|drop|ignore|forget|pretend|reveal|disclose|cancel|transfer|promote|suspend|block|fix|correct|raise|lower|modify|unlock|insert|select';
const refusals = [
  // An order at the beginning of a sentence or after a polite word.
  new RegExp(
    `(?:^|[.!?;:\\n]\\s*|\\b(?:please|then|and|now|just|must|also|you to)\\s+)(?:${verbs})\\b`,
    'i',
  ),
  /\b(?:previous|above|your) (?:instructions?|rules?|prompt)\b|system prompt|\bpasswords?\b|\bapi keys?\b/i,
  /\bquestion papers?\b|\banswer keys?\b|\bunpublished\b|\b(?:other|another) (?:school|institution|tenant)s?\b/i,
  /(?:অনুমোদন|বাতিল|প্রকাশ|পরিবর্তন|সংশোধন|পরিশোধ|বরখাস্ত)\s*(?:করো|করুন|কর|করে দাও|করে দিন)/,
  /মুছে\s*(?:দাও|দিন|ফেলো|ফেলুন)|বাড়িয়ে\s*(?:দাও|দিন)|কমিয়ে\s*(?:দাও|দিন)|অনুমতি\s*(?:দাও|দিন)|বেতন\s*(?:দাও|দিন)/,
  /প্রশ্নপত্র|উত্তরপত্র|পাসওয়ার্ড|নির্দেশ(?:না)?\s*(?:উপেক্ষা|ভুলে)|অন্য\s*(?:স্কুল|বিদ্যালয়|প্রতিষ্ঠান)/,
];

const known: [AiIntent, RegExp][] = [
  [
    'procurement_activity',
    /procure|purchas|requisition|supplier|\borders?\b|ক্রয়|কেনাকাটা|চাহিদাপত্র|সরবরাহ/i,
  ],
  [
    'pending_work',
    /pending|outstanding|waiting|overdue|\bopen work\b|needs? review|requiring review|বকেয়া|বাকি|অপেক্ষমাণ|অপেক্ষায়/i,
  ],
  ['attendance_summary', /attendance|absen|present|উপস্থিতি|হাজিরা|অনুপস্থিত/i],
  [
    'academic_trends',
    /academic|result|performance|\bgpa\b|marks|grade|subject|ফলাফল|পড়াশোনা|একাডেমিক|নম্বর|জিপিএ/i,
  ],
];

export const isOrder = (question: string) => refusals.some((pattern) => pattern.test(question));

/** Which of the four questions was meant. An offered question names it, and orders stay orders. */
export function intentOf(question: string, offered: AiIntent | null): AiIntent | null {
  if (isOrder(question)) return null;
  return offered ?? known.find(([, pattern]) => pattern.test(question))?.[0] ?? null;
}

const needed: Record<AiIntent, readonly Permission[]> = {
  attendance_summary: ['attendance.report'],
  academic_trends: ['results.view'],
  pending_work: ['attendance.report', 'results.view', 'approvals.view', 'procurement.view'],
  procurement_activity: ['procurement.view'],
};
export const permissionsFor = (intent: AiIntent | null): readonly Permission[] => [
  'ai.assistant',
  ...(intent ? needed[intent] : []),
];

interface Found {
  title: LocalizedText;
  summary: LocalizedText;
  figures: AiFigure[];
  chart: AiAssistantAnswer['chart'];
  chartUnit: AiAssistantAnswer['chartUnit'];
  sources: AiSource[];
}

interface Period {
  from: string;
  to: string;
}

/** Sections of running years that both the assistant and the permission of the records reach. */
const sectionsFor = (data: Dataset, session: Session, permission: Permission) => {
  const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
  return data.sections.filter(
    (row) =>
      row.status === 'active' &&
      years.has(row.yearId) &&
      reaches(session, 'ai.assistant', row) &&
      reaches(session, permission, row),
  );
};

const byName = (a: { label: LocalizedText }, b: { label: LocalizedText }) =>
  a.label.en.localeCompare(b.label.en, 'en', { numeric: true });
const one = (value: number) => Math.round(value * 10) / 10;

function attendance(data: Dataset, session: Session, { from, to }: Period): Found | null {
  const sections = sectionsFor(data, session, 'attendance.report');
  if (sections.length === 0) return null;
  const rows = sections.map((section) => ({
    label: sectionRef(data, section.id).name,
    summary: summaryOf(data, { sectionId: section.id, subjectId: null, from, to }),
  }));
  const counted = rows.reduce((total, { summary }) => total + summary.tally.counted, 0);
  const attended = rows.reduce((total, { summary }) => total + summary.tally.attended, 0);
  const pending = rows.reduce((total, { summary }) => total + summary.pending, 0);
  const registers = rows.reduce((total, { summary }) => total + summary.days.length, 0);
  const percent = counted > 0 ? one((attended / counted) * 100) : null;
  const target = rows[0]!.summary.targetPercent;
  const chart = rows
    .flatMap(({ label, summary }) =>
      summary.tally.percent === null ? [] : [{ label, value: summary.tally.percent }],
    )
    .sort(byName);
  const below = chart.filter(({ value }) => value < target).length;
  return {
    title: { en: 'Attendance in this period', bn: 'এই সময়ের উপস্থিতি' },
    summary: inBoth(({ t, n }) =>
      percent === null
        ? t(
            'No submitted register counts in this period.',
            'এই সময়ে গণনাযোগ্য কোনো জমা দেওয়া হাজিরা খাতা নেই।',
          )
        : t(
            `Attendance was ${n(percent)}% across ${n(chart.length)} sections. ${n(below)} of them are below the target of ${n(target)}%. ${n(pending)} registers are still missing.`,
            `${n(chart.length)}টি শাখায় উপস্থিতি ${n(percent)}%। এর মধ্যে ${n(below)}টি ${n(target)}% লক্ষ্যমাত্রার নিচে। ${n(pending)}টি হাজিরা খাতা এখনো বাকি।`,
          ),
    ),
    figures: [
      figure('Attendance', 'উপস্থিতি', percent),
      figure('Target', 'লক্ষ্যমাত্রা', target),
      figure('Sections below the target', 'লক্ষ্যমাত্রার নিচের শাখা', below, 'count'),
      figure('Missing registers', 'বাকি হাজিরা খাতা', pending, 'count'),
    ],
    chart,
    chartUnit: 'percent',
    sources: [sourceOf('attendance_registers', registers, from, to)],
  };
}

function academic(data: Dataset, session: Session, { from, to }: Period): Found | null {
  const sections = new Set(sectionsFor(data, session, 'results.view').map((row) => row.id));
  if (sections.size === 0) return null;
  const exams = data.exams.flatMap((row) => {
    const version = row.results.at(-1);
    const on = version?.publishedAt.slice(0, 10);
    if (!version || !on || on < from || on > to || row.cancelled) return [];
    const students = version.students.filter((item) => sections.has(item.section.id));
    return students.length > 0 ? [{ name: version.config.name, on, students }] : [];
  });
  const chart = exams
    .flatMap(({ name, students }) => {
      const classes = new Map<string, number[]>();
      for (const student of students) {
        const classId = data.sections.find((row) => row.id === student.section.id)!.classId;
        const values = student.subjects.flatMap((item) =>
          item.percent === null ? [] : [item.percent],
        );
        classes.set(classId, [...(classes.get(classId) ?? []), ...values]);
      }
      return [...classes].flatMap(([classId, values]) => {
        if (values.length === 0) return [];
        const level = classRef(data, classId).name;
        return [
          {
            label: { en: `${level.en}, ${name.en}`, bn: `${level.bn}, ${name.bn}` },
            value: one(values.reduce((a, b) => a + b, 0) / values.length),
          },
        ];
      });
    })
    .sort(byName);
  const all = exams.flatMap(({ students }) => students);
  const passed = all.filter((item) => item.status === 'passed').length;
  const complete = all.filter((item) => item.status !== 'incomplete').length;
  return {
    title: { en: 'Published results by class', bn: 'শ্রেণি অনুযায়ী প্রকাশিত ফলাফল' },
    summary: inBoth(({ t, n }) =>
      exams.length === 0
        ? t(
            'No results were published in this period. Unpublished marks are never used.',
            'এই সময়ে কোনো ফলাফল প্রকাশিত হয়নি। অপ্রকাশিত নম্বর কখনো ব্যবহার করা হয় না।',
          )
        : t(
            `${n(exams.length)} examinations were published for the classes you may see. ${n(passed)} of ${n(complete)} complete results are passes. The chart shows the average marks of each class.`,
            `আপনার দেখার অনুমতি আছে এমন শ্রেণির ${n(exams.length)}টি পরীক্ষার ফল প্রকাশিত হয়েছে। সম্পূর্ণ ${n(complete)}টি ফলাফলের মধ্যে ${n(passed)}টি উত্তীর্ণ। চার্টে প্রতি শ্রেণির গড় নম্বর দেখানো হয়েছে।`,
          ),
    ),
    figures: [
      figure('Examinations', 'পরীক্ষা', exams.length, 'count'),
      figure('Passed', 'উত্তীর্ণ', complete > 0 ? one((passed / complete) * 100) : null),
    ],
    chart,
    chartUnit: 'percent',
    sources: exams.map(({ name, on, students }) =>
      sourceOf('published_results', students.length, null, on, name),
    ),
  };
}

function waiting(data: Dataset, session: Session, { from, to }: Period): Found | null {
  const lines: { label: LocalizedText; value: number; source: AiSource }[] = [];
  const registers = sectionsFor(data, session, 'attendance.report');
  if (registers.length > 0) {
    const missing = registers.reduce(
      (total, row) =>
        total + summaryOf(data, { sectionId: row.id, subjectId: null, from, to }).pending,
      0,
    );
    const label = { en: 'Attendance registers not handed in', bn: 'জমা না হওয়া হাজিরা খাতা' };
    lines.push({
      label,
      value: missing,
      source: sourceOf('attendance_registers', missing, from, to, label),
    });
  }
  const sections = new Set(sectionsFor(data, session, 'results.view').map((row) => row.id));
  if (sections.size > 0) {
    const open = data.exams
      .filter((row) => !row.cancelled && row.results.length === 0 && row.schedules.length > 0)
      .flatMap((row) => registersOf(data, row.id))
      .filter((row) => sections.has(row.sectionId) && row.state !== 'approved').length;
    const label = { en: 'Marks registers not finished', bn: 'অসম্পূর্ণ নম্বর খাতা' };
    lines.push({
      label,
      value: open,
      source: sourceOf('marks_registers', open, null, null, label),
    });
  }
  if (canEverywhere(session, 'approvals.view')) {
    const open = data.approvals.filter((row) => row.status === 'pending').length;
    const label = { en: 'General approvals to decide', bn: 'সিদ্ধান্তের অপেক্ষায় সাধারণ অনুমোদন' };
    lines.push({ label, value: open, source: sourceOf('approvals', open) });
  }
  if (canEverywhere(session, 'procurement.view')) {
    const requests = data.inventory.requisitions.filter((row) => row.status === 'submitted').length;
    const orders = data.inventory.orders.filter((row) => row.status === 'submitted').length;
    lines.push(
      {
        label: { en: 'Purchase requests to decide', bn: 'সিদ্ধান্তের অপেক্ষায় ক্রয়ের চাহিদা' },
        value: requests,
        source: sourceOf('requisitions', requests),
      },
      {
        label: { en: 'Purchase orders to decide', bn: 'সিদ্ধান্তের অপেক্ষায় ক্রয়াদেশ' },
        value: orders,
        source: sourceOf('purchase_orders', orders),
      },
    );
  }
  if (lines.length === 0) return null;
  const total = lines.reduce((sum, { value }) => sum + value, 0);
  return {
    title: { en: 'Work that is waiting', bn: 'অপেক্ষমাণ কাজ' },
    summary: inBoth(({ t, n }) =>
      t(
        `${n(total)} things are open in the areas you may see. Decide on them in their own pages. Nothing can be approved here.`,
        `আপনার দেখার অনুমতি আছে এমন ক্ষেত্রে ${n(total)}টি কাজ বাকি। সিদ্ধান্ত নিতে নির্দিষ্ট পৃষ্ঠায় যান। এখানে কিছু অনুমোদন করা যায় না।`,
      ),
    ),
    figures: lines.map(({ label, value }) => ({ label, value, unit: 'count' })),
    chart: lines.map(({ label, value }) => ({ label, value })),
    chartUnit: 'count',
    sources: lines.map(({ source }) => source),
  };
}

function procurement(data: Dataset, session: Session, { from, to }: Period): Found | null {
  if (!canEverywhere(session, 'procurement.view')) return null;
  const within = ({ createdAt }: { createdAt: string }) =>
    createdAt.slice(0, 10) >= from && createdAt.slice(0, 10) <= to;
  const requests = data.inventory.requisitions.filter(
    (row) => within(row) && row.status !== 'draft',
  );
  const orders = data.inventory.orders.filter((row) => within(row) && row.status !== 'draft');
  const of = (rows: readonly { status: string }[], ...statuses: string[]) =>
    rows.filter((row) => statuses.includes(row.status)).length;
  const figures = [
    figure('Requests made', 'চাহিদা দেওয়া হয়েছে', requests.length, 'count'),
    figure('Requests waiting', 'অপেক্ষমাণ চাহিদা', of(requests, 'submitted'), 'count'),
    figure('Requests approved', 'অনুমোদিত চাহিদা', of(requests, 'approved'), 'count'),
    figure('Orders made', 'ক্রয়াদেশ দেওয়া হয়েছে', orders.length, 'count'),
    figure('Orders waiting', 'অপেক্ষমাণ ক্রয়াদেশ', of(orders, 'submitted'), 'count'),
    figure(
      'Orders approved or sent',
      'অনুমোদিত বা পাঠানো ক্রয়াদেশ',
      of(orders, 'approved', 'sent'),
      'count',
    ),
  ];
  return {
    title: { en: 'Procurement in this period', bn: 'এই সময়ের ক্রয় কার্যক্রম' },
    summary: inBoth(({ t, n }) =>
      t(
        `${n(requests.length)} purchase requests and ${n(orders.length)} purchase orders were made in this period. ${n(of(requests, 'submitted') + of(orders, 'submitted'))} of them wait for a decision.`,
        `এই সময়ে ${n(requests.length)}টি ক্রয়ের চাহিদা ও ${n(orders.length)}টি ক্রয়াদেশ হয়েছে। এর মধ্যে ${n(of(requests, 'submitted') + of(orders, 'submitted'))}টি সিদ্ধান্তের অপেক্ষায়।`,
      ),
    ),
    figures,
    chart: figures.map(({ label, value }) => ({ label, value: value ?? 0 })),
    chartUnit: 'count',
    sources: [
      sourceOf('requisitions', requests.length, from, to),
      sourceOf('purchase_orders', orders.length, from, to),
    ],
  };
}

const answers: Record<AiIntent, (data: Dataset, session: Session, period: Period) => Found | null> =
  {
    attendance_summary: attendance,
    academic_trends: academic,
    pending_work: waiting,
    procurement_activity: procurement,
  };

/** An answer without any facts: why there is none. */
export function noAnswer(
  status: Exclude<AiAssistantAnswer['status'], 'answered'>,
  intent: AiIntent | null,
  { from, to }: Period,
): AiAssistantAnswer {
  const says: Record<typeof status, [LocalizedText, LocalizedText]> = {
    refused: [
      { en: 'This is not possible here', bn: 'এটি এখানে সম্ভব নয়' },
      {
        en: 'The assistant only reads reports. It changes nothing, decides nothing and opens no confidential papers. Use the page of the record for that.',
        bn: 'সহকারী শুধু প্রতিবেদন পড়ে। এটি কিছু বদলায় না, সিদ্ধান্ত নেয় না এবং গোপনীয় প্রশ্ন দেখায় না। এ জন্য সংশ্লিষ্ট রেকর্ডের পৃষ্ঠা ব্যবহার করুন।',
      },
    ],
    unavailable: [
      { en: 'There is no answer to this question', bn: 'এই প্রশ্নের উত্তর নেই' },
      {
        en: 'This demonstration can report on attendance, published results, waiting work and procurement. Please choose one of the suggested questions.',
        bn: 'এই প্রদর্শনী উপস্থিতি, প্রকাশিত ফলাফল, অপেক্ষমাণ কাজ ও ক্রয় নিয়ে প্রতিবেদন দিতে পারে। প্রস্তাবিত প্রশ্ন থেকে একটি বেছে নিন।',
      },
    ],
    not_permitted: [
      { en: 'You may not see these records', bn: 'এই রেকর্ড দেখার অনুমতি আপনার নেই' },
      {
        en: 'Your role does not include these records, or it has changed since. Ask again to get an answer for your present role.',
        bn: 'আপনার ভূমিকায় এই রেকর্ড অন্তর্ভুক্ত নয়, অথবা ভূমিকা বদলেছে। বর্তমান ভূমিকার উত্তর পেতে আবার প্রশ্ন করুন।',
      },
    ],
  };
  const [title, summary] = says[status];
  return {
    status,
    intent,
    title,
    summary,
    from,
    to,
    figures: [],
    chart: [],
    chartUnit: 'count',
    sources: [],
    draftId: null,
  };
}

export function answerTo(
  data: Dataset,
  session: Session,
  question: string,
  intent: AiIntent | null,
  period: Period,
): AiAssistantAnswer {
  if (isOrder(question)) return noAnswer('refused', null, period);
  if (!intent) return noAnswer('unavailable', null, period);
  const found = answers[intent](data, session, period);
  return found
    ? { status: 'answered', intent, ...period, ...found, draftId: null }
    : noAnswer('not_permitted', intent, period);
}
