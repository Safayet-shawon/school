// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { examShapes as shapes } from '@/mocks/rules/exam-shapes';
import { record } from '@/mocks/rules/shape';
import { call, setUpMockApi } from './mock-api';
import { nasrin, refused } from './phase-03';
import { mahbub } from './phase-04';
import { newExam, rafiqul, session } from './phase-06';
import { variantsOf } from './request-shapes';

setUpMockApi();

const command = { version: 1, submissionKey: 'a-key-of-its-own' };
const why = { ...command, reason: 'A reason' };
const note = { ...command, note: 'n' };
const { submissionKey, ...config } = newExam({
  subjects: newExam().subjects.map((subject) => ({
    ...subject,
    passPercent: 33,
    components: subject.components.map((part) => ({ ...part, passMarks: 7 })),
  })),
});
const exam = { submissionKey, ...config };
const mark = { componentId: 'c', state: 'present', marks: 3 };
const rooms = [{ roomId: 'room-307', rows: 4, columns: 3 }];
const question = {
  ...command,
  subjectId: 'mathematics',
  classId: 'c9',
  chapterId: 'chapter',
  topic: 'Topic',
  kind: 'mcq',
  marks: 1,
  difficulty: 'easy',
  text: 'Text',
  options: [{ text: 'One', correct: true }],
  answer: 'a',
  guideline: 'g',
};
const paper = {
  ...command,
  examId: 'e',
  examSubjectId: 's',
  title: 'Title',
  minutes: 60,
  instructions: 'i',
  sections: [{ id: 'p', title: 'Part', instructions: 'i', items: [{ questionId: 'q', marks: 1 }] }],
};

const ofExam = '/examinations/exams/{examId}';
const ofSeats = `${ofExam}/sessions/{sessionId}/seating`;
const ofMarks = '/examinations/marks/{registerId}';
const ofPaper = '/examinations/question-papers/{paperId}';
type Method = 'post' | 'put';
const changes: [Method, string, keyof typeof shapes, object, object][] = [
  [
    'post',
    '/examinations/types',
    'type',
    { name: config.name, category: 'annual', active: true, version: 1 },
    rafiqul,
  ],
  [
    'put',
    '/examinations/types/{typeId}',
    'type',
    { name: config.name, category: 'annual', active: true, version: 1 },
    rafiqul,
  ],
  ['post', '/examinations/exams', 'exam', exam, rafiqul],
  ['put', ofExam, 'examUpdate', { ...exam, version: 1 }, rafiqul],
  ['post', `${ofExam}/cancellation`, 'reason', why, rafiqul],
  ['put', `${ofExam}/schedule`, 'schedule', { version: 1, sessions: [session()] }, rafiqul],
  ['post', `${ofExam}/schedule/check`, 'schedule', { version: 1, sessions: [session()] }, rafiqul],
  ['post', `${ofExam}/schedule/publication`, 'note', note, rafiqul],
  [
    'put',
    `${ofMarks}/draft`,
    'marks',
    { version: 1, entries: [{ studentId: 's', components: [mark] }] },
    nasrin,
  ],
  ['post', `${ofMarks}/submission`, 'command', command, nasrin],
  ['post', `${ofMarks}/verification`, 'note', note, rafiqul],
  ['post', `${ofMarks}/return`, 'reason', why, rafiqul],
  ['post', `${ofMarks}/approval`, 'note', note, mahbub],
  ['post', `${ofMarks}/assignment`, 'assignment', { ...why, teacherId: 't' }, rafiqul],
  ['post', `${ofMarks}/adjustments`, 'adjustment', { ...why, studentId: 's', ...mark }, rafiqul],
  [
    'post',
    `${ofMarks}/adjustments/{adjustmentId}/decision`,
    'decision',
    { ...note, decision: 'approved' },
    mahbub,
  ],
  ['post', `${ofExam}/results/publication`, 'note', note, rafiqul],
  ['post', `${ofExam}/results/export`, 'resultExport', { version: 1, sectionId: 's' }, rafiqul],
  [
    'post',
    `${ofExam}/results/corrections`,
    'correction',
    { submissionKey, resultVersion: 1, studentId: 's', examSubjectId: 'e', ...mark, reason: 'r' },
    nasrin,
  ],
  [
    'post',
    '/examinations/corrections/{correctionId}/decision',
    'decision',
    { ...note, decision: 'approved' },
    mahbub,
  ],
  [
    'put',
    ofSeats,
    'seating',
    { version: 0, rooms, seats: [{ studentId: 's', roomId: 'r', row: 1, column: 1 }] },
    rafiqul,
  ],
  ['post', `${ofSeats}/suggestion`, 'seatingRequest', { rooms, order: 'roll' }, rafiqul],
  ['post', `${ofSeats}/publication`, 'note', note, rafiqul],
  [
    'post',
    `${ofExam}/duties`,
    'duty',
    { submissionKey, sessionId: 's', roomId: 'r', staffId: 't' },
    rafiqul,
  ],
  [
    'post',
    `${ofExam}/duties/publication`,
    'dutyPublication',
    { submissionKey, duties: [{ id: 'd', version: 1 }] },
    rafiqul,
  ],
  [
    'post',
    `${ofExam}/duties/{dutyId}/replacement`,
    'replacement',
    { ...why, staffId: 't' },
    rafiqul,
  ],
  ['post', `${ofExam}/duties/{dutyId}/cancellation`, 'reason', why, rafiqul],
  ['post', `${ofExam}/admit-cards`, 'cards', { submissionKey, studentIds: ['s'] }, rafiqul],
  [
    'post',
    `${ofExam}/admit-cards/{studentId}/reissue`,
    'reissue',
    { submissionKey, issue: 1, reason: 'r' },
    rafiqul,
  ],
  ['post', '/examinations/questions', 'question', question, nasrin],
  ['put', '/examinations/questions/{questionId}', 'question', question, nasrin],
  [
    'post',
    '/examinations/questions/{questionId}/status',
    'questionStatus',
    { ...command, status: 'active' },
    nasrin,
  ],
  ['post', '/examinations/question-papers', 'paper', paper, nasrin],
  ['put', ofPaper, 'paper', paper, nasrin],
  ['post', `${ofPaper}/submission`, 'command', command, nasrin],
  ['post', `${ofPaper}/review`, 'decision', { ...note, decision: 'approved' }, rafiqul],
  ['post', `${ofPaper}/lock`, 'command', command, rafiqul],
  ['post', `${ofPaper}/revision`, 'reason', why, nasrin],
  ['post', `${ofPaper}/access`, 'access', { kind: 'print' }, nasrin],
];

describe('every examination request follows its contract', () => {
  it.each(changes)('%s %s', (method, path, shape, good) => {
    const check = record(shapes[shape]);
    const problems = (body: unknown) => {
      const fields: Record<string, string> = {};
      check(body, '', fields);
      return Object.keys(fields);
    };
    expect(problems(good)).toEqual([]);
    const { broken, atLimit } = variantsOf(path, method, good);
    expect(broken.length).toBeGreaterThan(2);
    const accepted = broken.filter((item) => problems(item.body).length === 0);
    expect(accepted.map((item) => item.name)).toEqual([]);
    const rejected = atLimit.filter((item) => problems(item.body).length > 0);
    expect(rejected.map((item) => item.name)).toEqual([]);
  });

  it.each(changes)(
    '%s %s answers a broken body and saves nothing',
    async (method, path, _, __, caller) => {
      const place = path.replaceAll(/\{\w+\}/g, 'x');
      for (const body of ['', 'null', '[]']) {
        const answer = await refused(() =>
          call(place, caller, { method: method.toUpperCase(), body }),
        );
        expect([404, 422]).toContain(answer.status);
      }
    },
  );
});
