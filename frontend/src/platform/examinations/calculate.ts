import type {
  ComponentMark,
  ComponentResult,
  ExamComponent,
  ExamRules,
  ExamSubjectInput,
  GradeBand,
  GradingTemplate,
  ResultStep,
  StudentResult,
  SubjectResult,
} from '@/api/types';
import { add, compare, exact, minus, over, rounded, sum, times, zero, type Exact } from './exact';

/**
 * How marks become results. Everything here is worked out from its arguments and nothing else, so
 * the same marks under the same policy revision always give the same result, in the browser, in
 * the mock API and later in the backend. Nothing is rounded before the last step.
 *
 * Nothing here is an official rule. Every choice comes from the grading policy of the school.
 */
export interface Grading {
  template: GradingTemplate;
  rules: ExamRules;
}

type SubjectSetup = Pick<ExamSubjectInput, 'components' | 'combine' | 'passPercent'>;
export type SubjectOutcome = Omit<
  SubjectResult,
  'examSubjectId' | 'subject' | 'optional' | 'weight'
>;
export type CountedSubject = Pick<
  SubjectResult,
  'status' | 'point' | 'optional' | 'weight' | 'total' | 'maxTotal'
>;
export type Outcome = Pick<
  StudentResult,
  'status' | 'gpa' | 'grade' | 'total' | 'maxTotal' | 'failedSubjects' | 'steps'
>;

const byMarks = (bands: readonly GradeBand[]) => [...bands].sort((a, b) => a.from - b.from);

/** The grade of everybody who does not pass. */
export const failingBand = ({ bands }: Pick<GradingTemplate, 'bands'>) => byMarks(bands)[0]!;

/** Bands name whole percentages from 0 to 100, so every counted percentage has exactly one. */
export const bandOf = ({ bands }: Pick<GradingTemplate, 'bands'>, counted: number) =>
  byMarks(bands).findLast((band) => counted >= band.from)!;

/** The highest grade whose point has been reached. */
const bandOfPoint = ({ bands }: Pick<GradingTemplate, 'bands'>, gpa: number) =>
  byMarks(bands).findLast((band) => gpa >= band.point) ?? failingBand({ bands });

export type MarkProblem = 'missing' | 'negative' | 'above_max' | 'precision' | 'exempt_not_allowed';

/** What is wrong with one mark. A mark nobody entered is missing, and never zero. */
export function markProblem(
  component: Pick<ExamComponent, 'maxMarks'>,
  mark: Pick<ComponentMark, 'state' | 'marks'> | undefined,
  rules: Pick<ExamRules, 'marksDecimals' | 'allowExempt'>,
): MarkProblem | null {
  if (!mark || mark.state === 'not_entered') return 'missing';
  if (mark.state === 'exempt') return rules.allowExempt ? null : 'exempt_not_allowed';
  if (mark.state === 'absent') return null;
  if (mark.marks === null || !Number.isFinite(mark.marks)) return 'missing';
  if (mark.marks < 0) return 'negative';
  if (mark.marks > component.maxMarks) return 'above_max';
  if (Number(mark.marks.toFixed(rules.marksDecimals)) !== mark.marks) return 'precision';
  return null;
}

export function subjectResult(
  { components, combine, passPercent }: SubjectSetup,
  marks: readonly ComponentMark[],
  { template, rules }: Grading,
): SubjectOutcome {
  const notes: SubjectResult['notes'] = [];
  const note = (code: SubjectResult['notes'][number]) => {
    if (!notes.includes(code)) notes.push(code);
  };
  let open = false;
  let failed = false;
  const counted: { component: ExamComponent; value: Exact }[] = [];

  const parts = components.map((component): ComponentResult => {
    const mark = marks.find((item) => item.componentId === component.id);
    const part = { componentId: component.id, name: component.name, maxMarks: component.maxMarks };
    if (markProblem(component, mark, rules)) {
      open = true;
      note('missing_marks');
      return {
        ...part,
        state: mark?.state ?? 'not_entered',
        marks: mark?.marks ?? null,
        passed: null,
      };
    }
    const { state } = mark!;
    if (state === 'exempt') {
      note('exempt_left_out');
      return { ...part, state, marks: null, passed: null };
    }
    if (state === 'absent') {
      if (rules.absent === 'incomplete') {
        open = true;
        note('absent_open');
        return { ...part, state, marks: null, passed: null };
      }
      if (rules.absent === 'fail') failed = true;
      note(rules.absent === 'fail' ? 'absent_fails' : 'absent_zero');
    }
    const value = state === 'absent' ? 0 : mark!.marks!;
    counted.push({ component, value: exact(value) });
    const passed =
      component.passMarks === null ? null : compare(exact(value), exact(component.passMarks)) >= 0;
    if (passed === false && rules.componentPassing) {
      failed = true;
      note('component_failed');
    }
    return { ...part, state, marks: state === 'absent' ? null : value, passed };
  });

  const most = sum(counted.map(({ component }) => exact(component.maxMarks)));
  const nothing = { total: null, percent: null, countedPercent: null, grade: null, point: null };
  const base = { components: parts, notes, maxTotal: rounded(most, 2, 'down') };
  if (open) return { ...base, ...nothing, status: 'incomplete' };
  if (counted.length === 0) return { ...base, ...nothing, status: 'exempt' };

  const total = sum(counted.map(({ value }) => value));
  const weights = sum(counted.map(({ component }) => exact(component.weight)));
  const byWeight = combine === 'weights';
  // Weights of nothing but zero would leave the subject without a percentage.
  if (byWeight && compare(weights, zero) === 0)
    return { ...base, ...nothing, status: 'incomplete' };
  const share = byWeight
    ? over(
        sum(
          counted.map(({ component, value }) =>
            times(over(value, exact(component.maxMarks)), exact(component.weight)),
          ),
        ),
        weights,
      )
    : over(total, most);
  const percent = times(share, exact(100));
  const countedPercent = rounded(percent, 0, rules.fractions);
  if (compare(exact(countedPercent), percent) !== 0) {
    note(rules.fractions === 'down' ? 'fraction_down' : 'fraction_up');
  }
  if (countedPercent < (passPercent ?? template.passPercent)) {
    failed = true;
    note('below_pass');
  }
  const band = failed ? failingBand(template) : bandOf(template, countedPercent);
  return {
    ...base,
    status: failed ? 'failed' : 'passed',
    total: rounded(total, 2, 'down'),
    percent: rounded(percent, 2, 'down'),
    countedPercent,
    grade: band.grade,
    point: band.point,
  };
}

/** The whole result of one student. As long as one subject is open there is no GPA at all. */
export function overallResult(
  subjects: readonly CountedSubject[],
  { template, rules }: Grading,
): Outcome {
  const taken = subjects.filter((item) => item.status !== 'exempt');
  const compulsory = taken.filter((item) => !item.optional);
  const failedSubjects = compulsory.filter((item) => item.status === 'failed').length;
  const maxTotal = rounded(sum(taken.map((item) => exact(item.maxTotal))), 2, 'down');
  const steps: ResultStep[] = [];
  const step = (code: ResultStep['code'], value: number | null = null) =>
    steps.push({ code, value: value === null ? null : String(value) });

  if (compulsory.length === 0 || taken.some((item) => item.status === 'incomplete')) {
    step('incomplete');
    return {
      status: 'incomplete',
      gpa: null,
      grade: null,
      total: null,
      maxTotal,
      failedSubjects,
      steps,
    };
  }
  const total = rounded(sum(taken.map((item) => exact(item.total!))), 2, 'down');
  const weighted = rules.gpaMethod === 'weighted';
  const weightOf = (item: CountedSubject) => exact(weighted ? item.weight : 1);

  let points = sum(compulsory.map((item) => times(exact(item.point!), weightOf(item))));
  step(weighted ? 'weighted_sum' : 'points_sum', rounded(points, 2, 'down'));

  if (template.optionalSubjectBonus) {
    // One optional subject counts, the best one. It can only ever add.
    const best = taken
      .filter((item) => item.optional && item.status === 'passed')
      .map((item) =>
        times(minus(exact(item.point!), exact(rules.optionalAbovePoint)), weightOf(item)),
      )
      .reduce((most, bonus) => (compare(bonus, most) > 0 ? bonus : most), zero);
    if (compare(best, zero) > 0) {
      points = add(points, best);
      step('bonus', rounded(best, 2, 'down'));
    }
  }
  const divisor = sum(compulsory.map(weightOf));
  let gpa = over(points, divisor);
  step('divided_by', rounded(divisor, 2, 'down'));
  if (compare(gpa, exact(template.maxPoint)) > 0) {
    gpa = exact(template.maxPoint);
    step('capped', template.maxPoint);
  }
  if (failedSubjects > 0 && rules.failedCompulsory === 'fails_overall') {
    const { grade, point } = failingBand(template);
    step('failed_compulsory', failedSubjects);
    return { status: 'failed', gpa: point, grade, total, maxTotal, failedSubjects, steps };
  }
  const shown = rounded(gpa, rules.gpaDecimals, rules.gpaRounding);
  step('rounded', shown);
  const band = bandOfPoint(template, shown);
  return {
    status: band.grade === failingBand(template).grade ? 'failed' : 'passed',
    gpa: shown,
    grade: band.grade,
    total,
    maxTotal,
    failedSubjects,
    steps,
  };
}
