import { describe, expect, it } from 'vitest';
import { initials } from '@/design-system/components/avatar';
import { chartScale } from '@/sections/school-administration/dashboard/attendance-chart';
import { attendanceCsv } from '@/sections/school-administration/dashboard/attendance-csv';
import { dayPosition } from '@/sections/school-administration/dashboard/day-line';
import { accountsAt } from '@/mocks/fixtures/accounts';
import { createDataset } from '@/mocks/data/seed';
import { schoolDay } from '@/mocks/fixtures/school';
import { institutions } from '@/mocks/fixtures/institutions';
import { workspaces } from '@/platform/navigation/workspaces';
import { contrastRatio, themeIssues } from '@/platform/tenancy/theme';
import bn from '@messages/bn.json';
import en from '@messages/en.json';
import adminBn from '@messages/administration/bn.json';
import adminEn from '@messages/administration/en.json';
import recordsBn from '@messages/student-records/bn.json';
import recordsEn from '@messages/student-records/en.json';
import planningBn from '@messages/academic-planning/bn.json';
import planningEn from '@messages/academic-planning/en.json';
import financeBn from '@messages/finance/bn.json';
import financeEn from '@messages/finance/en.json';
import hrBn from '@messages/hr/bn.json';
import hrEn from '@messages/hr/en.json';
import inventoryBn from '@messages/inventory/bn.json';
import inventoryEn from '@messages/inventory/en.json';
import platformBn from '@messages/platform/bn.json';
import platformEn from '@messages/platform/en.json';
import teachingBn from '@messages/teaching/bn.json';
import teachingEn from '@messages/teaching/en.json';

const { periods, now } = schoolDay(14, [], []);
const at = (time: string) => `2026-11-17T${time}:00+06:00`;

describe('day line', () => {
  it('finds the period that is running', () => {
    const position = dayPosition(periods, now);
    expect(position.current?.id).toBe('p4');
    expect(position.minutesLeft).toBe(13);
    expect(position.progress).toBeCloseTo(162 / 325, 5);
  });

  it('gives a bell to the period it starts', () => {
    expect(dayPosition(periods, at('10:55')).current?.id).toBe('break');
  });

  it('stays at the ends outside school hours', () => {
    expect(dayPosition(periods, at('07:00'))).toMatchObject({ progress: 0, state: 'before' });
    expect(dayPosition(periods, at('13:25'))).toMatchObject({ progress: 1, state: 'after' });
    expect(dayPosition([], now).current).toBeNull();
  });
});

describe('attendance', () => {
  it('scales the chart to whole 5% steps that hold every value', () => {
    const { ticks, y } = chartScale([0.886, 0.942], 0.92);
    expect(ticks).toEqual([0.85, 0.9, 0.95]);
    expect(y(0.95)).toBeCloseTo(0);
    expect(y(0.85)).toBeCloseTo(100);
  });

  it('writes a spreadsheet that cannot run formulas', () => {
    const csv = attendanceCsv(
      {
        target: 0.92,
        shifts: [],
        days: [{ date: '2026-11-17', present: 9, enrolled: 10 }],
        classes: [{ id: 'x', name: { en: '=SUM(A1)', bn: '' }, present: 1, enrolled: 2 }],
      },
      { group: 'Date', present: 'Present', enrolled: 'Enrolled', rate: 'Rate' },
      'en',
    );
    expect(csv.split('\r\n')).toEqual([
      '"Date","Present","Enrolled","Rate %"',
      '"2026-11-17","9","10","90.0"',
      `"'=SUM(A1)","1","2","50.0"`,
    ]);
  });
});

describe('agreed scope', () => {
  it('never offers a module the school has excluded', () => {
    const records = institutions.map(({ slug }) => [accountsAt(slug), createDataset(slug)]);
    const everything = JSON.stringify([
      workspaces,
      en,
      adminEn,
      recordsEn,
      planningEn,
      teachingEn,
      platformEn,
      financeEn,
      hrEn,
      inventoryEn,
      records,
    ]);
    expect(everything).not.toMatch(
      /transport|librar|transfer|testimonial|certificate|student leave/i,
    );
    const bangla = JSON.stringify([
      bn,
      adminBn,
      recordsBn,
      planningBn,
      teachingBn,
      platformBn,
      financeBn,
      hrBn,
      inventoryBn,
      records,
    ]);
    expect(bangla).not.toMatch(/পরিবহন|গ্রন্থাগার|লাইব্রেরি|ছাড়পত্র|সনদ|প্রশংসাপত্র/);
  });
});

describe('colour contrast', () => {
  it.each(institutions.map((item) => [item.slug, item.theme] as const))(
    '%s theme is readable',
    (_, theme) => {
      expect(themeIssues(theme)).toEqual([]);
    },
  );

  it.each([
    ['ink-secondary on canvas', '#465773', '#F4F7FC', 4.5],
    ['ink-muted on canvas', '#5C6B84', '#F4F7FC', 4.5],
    ['ink-muted on sunken', '#5C6B84', '#EAF1FC', 4.5],
    ['input border on surface', '#7F8EA8', '#FFFFFF', 3],
    ['success on surface', '#137C50', '#FFFFFF', 4.5],
    ['warning on surface', '#94530C', '#FFFFFF', 4.5],
    ['danger on surface', '#B42332', '#FFFFFF', 4.5],
  ])('%s', (_, front, back, minimum) => {
    expect(contrastRatio(front, back)).toBeGreaterThanOrEqual(minimum);
  });
});

describe('languages', () => {
  const flatten = (value: object, prefix = ''): [string, string][] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'string'
        ? [[prefix + key, child] as [string, string]]
        : flatten(child, `${prefix}${key}.`),
    );
  const names = (text: string) =>
    [...new Set([...text.matchAll(/\{(\w+)/g)].map((match) => match[1]))].sort();

  describe.each([
    ['shared', en, bn],
    ['school administration', adminEn, adminBn],
    ['admission and student records', recordsEn, recordsBn],
    ['academic planning', planningEn, planningBn],
    ['teaching', teachingEn, teachingBn],
    ['platform', platformEn, platformBn],
    ['stock, purchases and the shop', inventoryEn, inventoryBn],
  ])('%s', (_, english, translated) => {
    const bangla = new Map(flatten(translated));

    it('has the same messages in English and Bangla', () => {
      expect([...bangla.keys()].sort()).toEqual(
        flatten(english)
          .map(([key]) => key)
          .sort(),
      );
    });

    it('uses the same values in both', () => {
      const plural = /plural/;
      for (const [key, text] of flatten(english)) {
        if (plural.test(text)) continue;
        expect([key, names(bangla.get(key)!)]).toEqual([key, names(text)]);
      }
    });
  });

  it('keeps vowel signs in Bengali initials', () => {
    expect(initials('Farhana Sultana')).toBe('FS');
    expect(initials('নাসরিন জাহান')).toBe('না');
  });
});
