import type { ImportKind } from '@/api/types';

/** The columns of each template. Anything else, a password column above all, is refused. */
export const importColumns = {
  classes: ['code', 'name_en', 'name_bn', 'level', 'groups'],
  sections: [
    'year',
    'class',
    'code',
    'name_en',
    'name_bn',
    'shift',
    'campus',
    'group',
    'capacity',
    'room',
    'class_teacher',
  ],
  subjects: ['code', 'name_en', 'name_bn', 'category', 'format', 'theory_marks', 'practical_marks'],
  rooms: ['code', 'name_en', 'name_bn', 'campus', 'building', 'floor', 'capacity', 'category'],
  accounts: [
    'institutional_id',
    'name_en',
    'name_bn',
    'category',
    'title_en',
    'title_bn',
    'department_en',
    'department_bn',
  ],
} as const satisfies Record<ImportKind, readonly string[]>;

export type ImportColumn = (typeof importColumns)[ImportKind][number];
export const importKinds = Object.keys(importColumns) as ImportKind[];
export const maxImportRows = 500;

/** A file may leave these out. Every other column has to be matched. */
export const optionalColumns: readonly ImportColumn[] = [
  'groups',
  'group',
  'room',
  'class_teacher',
  'theory_marks',
  'practical_marks',
  'floor',
  'department_en',
  'department_bn',
];

/** One invented row for each template, so the expected form of every value is plain. */
export const importExamples: Record<ImportKind, readonly string[]> = {
  classes: ['C5', 'Class 5', 'পঞ্চম শ্রেণি', '5', ''],
  sections: ['2026', 'C6', 'E', 'E', 'ঙ', 'MOR', 'MAIN', '', '60', '', ''],
  subjects: ['MUS', 'Music', 'সংগীত', 'arts', 'both', '50', '50'],
  rooms: ['R-601', 'Room 601', 'কক্ষ ৬০১', 'MAIN', 'Academic building', '6', '60', 'classroom'],
  accounts: [
    'TCH-9001',
    'Sample Teacher',
    'নমুনা শিক্ষক',
    'teacher',
    'Assistant teacher',
    'সহকারী শিক্ষক',
    'Academic',
    'শিক্ষা বিভাগ',
  ],
};

/** Headings that suggest a secret. Such a column is never read, matched or sent. */
export const looksSecret = (heading: string) =>
  /pass(word|code)?|\bpin\b|secret|token|\botp\b|credential|পাসওয়ার্ড|পিন/i.test(heading);
