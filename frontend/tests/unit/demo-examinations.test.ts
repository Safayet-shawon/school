// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { issuesOf } from '@/mocks/data/exam-marks';
import { paperProblems } from '@/mocks/data/exam-papers';
import { dutyProblem, seatingProblems } from '@/mocks/data/exam-rooms';
import {
  configProblems,
  publishedSchedule,
  scheduleConflicts,
  sessionOfExam,
  stageOf,
} from '@/mocks/data/examinations';
import { createDataset } from '@/mocks/data/seed';

const data = createDataset('rajarbag');

describe('the demo examinations', () => {
  it('follow the same rules as everything saved in the app', () => {
    expect(data.exams.map((row) => [row.id, configProblems(data, row.config, row)])).toEqual(
      data.exams.map((row) => [row.id, {}]),
    );
    const blocking = data.exams.flatMap((row) =>
      scheduleConflicts(data, row, publishedSchedule(row)?.sessions ?? [])
        .filter((item) => item.severity === 'blocking')
        .map((item) => (row.schedules.length > 0 ? [row.id, item.code, item.about?.en] : [])),
    );
    expect(blocking.filter((item) => item.length > 0)).toEqual([]);
  });

  it('show every stage of the work', () => {
    expect(data.exams.map((row) => stageOf(data, row))).toEqual([
      'published',
      'published',
      'marks_entry',
      'ready',
      'scheduled',
      'draft',
    ]);
    expect(new Set(data.marksRegisters.map((row) => row.state)).size).toBe(5);
    expect(new Set(data.papers.map((row) => row.status)).size).toBe(4);
  });

  it('have a teacher for every register, and sound marks wherever they were handed in', () => {
    expect(data.marksRegisters.filter((row) => !row.teacherId)).toEqual([]);
    const unsound = data.marksRegisters
      .filter((row) => ['submitted', 'verified', 'approved'].includes(row.state))
      .map((row) => [row.id, issuesOf(data, row).map((item) => item.code)] as const)
      .filter(([, codes]) => codes.length > 0);
    // The one proposal that waits for a decision is the point of that register.
    expect(unsound).toEqual([['mrk_exm_model_sub_model_c9_bangla_c9-b', ['open_adjustment']]]);
  });

  it('publish only plans, duties and papers that are possible', () => {
    for (const row of data.seating) {
      const exam = data.exams.find((item) => item.id === row.examId)!;
      const item = sessionOfExam(exam, row.sessionId)!;
      for (const plan of row.published) {
        expect(seatingProblems(data, exam, item, plan)).toEqual([]);
      }
    }
    expect(new Set(data.duties.map((row) => row.status))).toEqual(
      new Set(['published', 'replaced', 'draft']),
    );
    for (const row of data.duties.filter((item) => item.status !== 'replaced')) {
      const exam = data.exams.find((item) => item.id === row.examId)!;
      expect(dutyProblem(data, exam, row), row.id).toBeNull();
    }
    for (const row of data.papers) {
      expect(
        paperProblems(data, row).filter((item) => item.severity === 'blocking'),
        row.reference,
      ).toEqual([]);
    }
  });
});
