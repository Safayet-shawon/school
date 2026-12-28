import { describe, expect, it } from 'vitest';
import type { ComponentMark, ExamComponent, ExamRules, GradingTemplate } from '@/api/types';
import {
  bandOf,
  markProblem,
  overallResult,
  subjectResult,
  type CountedSubject,
} from '@/platform/examinations/calculate';
import { add, compare, exact, over, rounded, sum } from '@/platform/examinations/exact';

const name = { en: 'Part', bn: 'অংশ' };
const template: GradingTemplate = {
  id: 'gpa-5',
  name,
  maxPoint: 5,
  passPercent: 33,
  optionalSubjectBonus: true,
  isDefault: true,
  bands: [
    { grade: 'A+', from: 80, to: 100, point: 5 },
    { grade: 'A', from: 70, to: 79, point: 4 },
    { grade: 'A-', from: 60, to: 69, point: 3.5 },
    { grade: 'B', from: 50, to: 59, point: 3 },
    { grade: 'C', from: 40, to: 49, point: 2 },
    { grade: 'D', from: 33, to: 39, point: 1 },
    { grade: 'F', from: 0, to: 32, point: 0 },
  ],
};
const rules: ExamRules = {
  fractions: 'down',
  absent: 'fail',
  allowExempt: true,
  marksDecimals: 2,
  componentPassing: true,
  gpaMethod: 'equal',
  gpaDecimals: 2,
  gpaRounding: 'down',
  optionalAbovePoint: 2,
  failedCompulsory: 'fails_overall',
  approvalBy: ['principal'],
};
const part = (id: string, maxMarks: number, more: Partial<ExamComponent> = {}): ExamComponent => ({
  id,
  name,
  kind: 'theory',
  maxMarks,
  passMarks: null,
  weight: 0,
  ...more,
});
const got = (componentId: string, marks: number): ComponentMark => ({
  componentId,
  state: 'present',
  marks,
});
const without = (componentId: string, state: 'absent' | 'exempt' | 'not_entered') => ({
  componentId,
  state,
  marks: null,
});
const single = (marks: number, changed: Partial<ExamRules> = {}) =>
  subjectResult(
    { components: [part('a', 100)], combine: 'marks', passPercent: null },
    [got('a', marks)],
    { template, rules: { ...rules, ...changed } },
  );

describe('exact numbers', () => {
  it('add up decimals without drifting', () => {
    const tenths = sum(Array.from({ length: 10 }, () => exact(0.1)));
    expect(compare(tenths, exact(1))).toBe(0);
    expect(rounded(add(exact(0.1), exact(0.2)), 2, 'down')).toBe(0.3);
  });

  it('round only as asked, and refuse to divide by nothing', () => {
    expect(rounded(exact(4.125), 2, 'half_up')).toBe(4.13);
    expect(rounded(exact(4.125), 2, 'down')).toBe(4.12);
    expect(rounded(over(exact(2), exact(3)), 2, 'half_up')).toBe(0.67);
    expect(() => over(exact(1), exact(0))).toThrow(RangeError);
  });
});

describe('one subject', () => {
  it.each([
    [100, 'A+', 5],
    [80, 'A+', 5],
    [79.99, 'A', 4],
    [79.5, 'A', 4],
    [70, 'A', 4],
    [69.99, 'A-', 3.5],
    [33, 'D', 1],
    [32.99, 'F', 0],
    [0, 'F', 0],
  ])('gives %d percent the grade %s when fractions go down', (marks, grade, point) => {
    expect(single(marks)).toMatchObject({ grade, point });
  });

  it('gives fractions the next grade from one half on when the policy says so', () => {
    const up = { fractions: 'half_up' } as const;
    expect(single(79.5, up)).toMatchObject({ grade: 'A+', countedPercent: 80, percent: 79.5 });
    expect(single(79.49, up)).toMatchObject({ grade: 'A', countedPercent: 79 });
    expect(single(32.5, up)).toMatchObject({ status: 'passed', grade: 'D' });
    expect(single(79.5, up).notes).toContain('fraction_up');
  });

  it('has a grade for every percentage from 0 to 100', () => {
    for (let hundredth = 0; hundredth <= 10_000; hundredth += 1) {
      const result = single(hundredth / 100);
      expect(bandOf(template, result.countedPercent!).from).toBeLessThanOrEqual(hundredth / 100);
      expect(result.grade).not.toBeNull();
    }
  });

  it('counts components with different totals by their marks or by their weights', () => {
    const components = [part('t', 75, { weight: 50 }), part('p', 25, { weight: 50 })];
    const marks = [got('t', 60), got('p', 10)];
    const how = (combine: 'marks' | 'weights') =>
      subjectResult({ components, combine, passPercent: null }, marks, { template, rules });
    expect(how('marks')).toMatchObject({ total: 70, maxTotal: 100, percent: 70, grade: 'A' });
    // 60 of 75 is 80 %, 10 of 25 is 40 %, so equal weights give 60 %.
    expect(how('weights')).toMatchObject({ percent: 60, grade: 'A-' });
  });

  it('fails a subject over one component only where the policy asks for it', () => {
    const setup = {
      components: [part('t', 75, { passMarks: 25 }), part('p', 25, { passMarks: 8 })],
      combine: 'marks' as const,
      passPercent: null,
    };
    const marks = [got('t', 70), got('p', 7.99)];
    const strict = subjectResult(setup, marks, { template, rules });
    expect(strict).toMatchObject({ status: 'failed', grade: 'F', point: 0, total: 77.99 });
    expect(strict.notes).toContain('component_failed');
    expect(strict.components.map((item) => item.passed)).toEqual([true, false]);
    const open = { template, rules: { ...rules, componentPassing: false } };
    expect(subjectResult(setup, marks, open)).toMatchObject({ status: 'passed', grade: 'A' });
  });

  it('may ask for more than the general pass mark in one subject', () => {
    const setup = { components: [part('a', 100)], combine: 'marks' as const, passPercent: 40 };
    const result = subjectResult(setup, [got('a', 39)], { template, rules });
    expect(result).toMatchObject({ status: 'failed', grade: 'F' });
  });

  it('never reads a missing mark as zero', () => {
    const setup = {
      components: [part('t', 75), part('p', 25)],
      combine: 'marks' as const,
      passPercent: null,
    };
    for (const marks of [[got('t', 70)], [got('t', 70), without('p', 'not_entered')]]) {
      expect(subjectResult(setup, marks, { template, rules })).toMatchObject({
        status: 'incomplete',
        total: null,
        percent: null,
        grade: null,
        point: null,
      });
    }
  });

  it('treats an absence exactly as the policy says', () => {
    const setup = {
      components: [part('t', 75), part('p', 25)],
      combine: 'marks' as const,
      passPercent: null,
    };
    const marks = [got('t', 70), without('p', 'absent')];
    const how = (absent: ExamRules['absent']) =>
      subjectResult(setup, marks, { template, rules: { ...rules, absent } });
    expect(how('fail')).toMatchObject({ status: 'failed', grade: 'F' });
    expect(how('zero')).toMatchObject({ status: 'passed', percent: 70, grade: 'A' });
    expect(how('incomplete')).toMatchObject({ status: 'incomplete', grade: null });
    expect(how('zero').components[1]).toMatchObject({ state: 'absent', marks: null });
  });

  it('leaves an exempt component out of the total, and only where that is allowed', () => {
    const setup = {
      components: [part('t', 75), part('p', 25)],
      combine: 'marks' as const,
      passPercent: null,
    };
    const marks = [got('t', 60), without('p', 'exempt')];
    expect(subjectResult(setup, marks, { template, rules })).toMatchObject({
      status: 'passed',
      maxTotal: 75,
      percent: 80,
    });
    const strict = { template, rules: { ...rules, allowExempt: false } };
    expect(subjectResult(setup, marks, strict).status).toBe('incomplete');
    const all = [without('t', 'exempt'), without('p', 'exempt')];
    expect(subjectResult(setup, all, { template, rules }).status).toBe('exempt');
  });
});

describe('one mark', () => {
  const component = { maxMarks: 75 };
  it.each([
    [got('a', 75), null],
    [got('a', 0), null],
    [got('a', 75.01), 'above_max'],
    [got('a', -1), 'negative'],
    [got('a', 10.255), 'precision'],
    [got('a', Number.NaN), 'missing'],
    [without('a', 'not_entered'), 'missing'],
    [without('a', 'absent'), null],
    [undefined, 'missing'],
  ])('%o is %s', (mark, problem) => {
    expect(markProblem(component, mark, rules)).toBe(problem);
  });

  it('follows the decimals of the policy', () => {
    expect(markProblem(component, got('a', 10.5), { ...rules, marksDecimals: 0 })).toBe(
      'precision',
    );
    expect(markProblem(component, got('a', 0.29), rules)).toBeNull();
  });
});

describe('the whole result', () => {
  const subject = (point: number | null, more: Partial<CountedSubject> = {}): CountedSubject => ({
    status: point === null ? 'incomplete' : point > 0 ? 'passed' : 'failed',
    point,
    optional: false,
    weight: 1,
    total: point === null ? null : 50,
    maxTotal: 100,
    ...more,
  });
  const of = (subjects: CountedSubject[], changed: Partial<ExamRules> = {}) =>
    overallResult(subjects, { template, rules: { ...rules, ...changed } });

  it('is the average of the points', () => {
    expect(of([subject(5), subject(4), subject(3.5)])).toMatchObject({
      status: 'passed',
      gpa: 4.16,
      grade: 'A',
      total: 150,
      maxTotal: 300,
    });
    expect(of([subject(5), subject(4), subject(3.5)], { gpaRounding: 'half_up' }).gpa).toBe(4.17);
  });

  it('can weigh subjects', () => {
    const subjects = [subject(5, { weight: 3 }), subject(3, { weight: 1 })];
    expect(of(subjects, { gpaMethod: 'weighted' }).gpa).toBe(4.5);
    expect(of(subjects).gpa).toBe(4);
  });

  it('adds only what an optional subject has above the agreed point, up to the most', () => {
    const optional = (point: number) => subject(point, { optional: true });
    expect(of([subject(4), subject(4), optional(5)]).gpa).toBe(5);
    expect(of([subject(4), subject(4), optional(3)]).gpa).toBe(4.5);
    expect(of([subject(4), subject(4), optional(1)]).gpa).toBe(4);
    const capped = of([subject(5), optional(5)]);
    expect(capped.gpa).toBe(5);
    expect(capped.steps.map((item) => item.code)).toContain('capped');
  });

  it('is never pulled down by a failed optional subject', () => {
    expect(of([subject(4), subject(0, { optional: true })])).toMatchObject({
      status: 'passed',
      gpa: 4,
      failedSubjects: 0,
    });
  });

  it('fails with one failed compulsory subject, unless the policy only counts it', () => {
    const subjects = [subject(5), subject(5), subject(0)];
    expect(of(subjects)).toMatchObject({ status: 'failed', gpa: 0, grade: 'F', failedSubjects: 1 });
    expect(of(subjects, { failedCompulsory: 'counts_only' })).toMatchObject({
      status: 'passed',
      gpa: 3.33,
      failedSubjects: 1,
    });
  });

  it('has no GPA while a subject is open, or when nothing counts', () => {
    const open = { status: 'incomplete', gpa: null, grade: null, total: null };
    expect(of([subject(5), subject(null)])).toMatchObject(open);
    expect(of([subject(5), subject(null, { optional: true })])).toMatchObject(open);
    expect(of([])).toMatchObject(open);
    expect(of([subject(null, { status: 'exempt' })])).toMatchObject(open);
  });

  it('gives the same answer every time', () => {
    const subjects = [subject(5), subject(3.5), subject(4, { optional: true })];
    expect(of(subjects)).toEqual(of(subjects));
  });
});
