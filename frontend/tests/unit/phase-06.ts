import { expect } from 'vitest';
import type {
  ExamConfig,
  ExamDetail,
  ExamInput,
  ExamResults,
  MarksDraftInput,
  MarksRegister,
} from '@/api/types';
import type { Caller } from './mock-api';
import { get, post, put } from './phase-03';

/** Examination controller and nothing else. */
export const rafiqul = { account: 'usr_rafiq' };
export const habibur = { account: 'usr_habibur' };
export const shamima = { account: 'usr_shamima' };
export const tahmidId = 'std_rajarbag_tahmid';

export const halfYearly = 'exm_half';
export const october = 'exm_oct';
export const model = 'exm_model';
export const physicsTest = 'exm_phy';
export const annual = 'exm_annual';
export const december = 'exm_dec';

export const registerId = (exam: string, group: string, subject: string, section: string) =>
  `mrk_exm_${exam}_sub_${exam}_${group}_${subject}_${section}`;

let count = 0;
export const key = () => `examination-test-${(count += 1)}`;

export async function ok<T>(answer: Promise<{ status: number; body: T }>, status = 200) {
  const { status: got, body } = await answer;
  expect(got, JSON.stringify(body).slice(0, 600)).toBe(status);
  return body;
}

export const examOf = (id: string, caller: Caller = rafiqul): Promise<ExamDetail> =>
  ok(get(`/examinations/exams/${id}`, caller));
export const registerOf = (id: string, caller: Caller): Promise<MarksRegister> =>
  ok(get(`/examinations/marks/${id}`, caller));
export const resultsOf = (id: string, caller: Caller, query = ''): Promise<ExamResults> =>
  ok(get(`/examinations/exams/${id}/results${query}`, caller));

/** One step with an examination as it stands now. */
export async function examStep(id: string, path: string, more: object, caller: Caller = rafiqul) {
  const { summary } = await examOf(id);
  return post(
    `/examinations/exams/${id}/${path}`,
    { version: summary.version, submissionKey: key(), ...more },
    caller,
  );
}

/** One step with a register. The version is read by somebody who may always see it. */
export async function markStep(
  id: string,
  path: string,
  more: object,
  caller: Caller,
  reader: Caller = rafiqul,
) {
  const { summary } = await registerOf(id, reader);
  return post(
    `/examinations/marks/${id}/${path}`,
    { version: summary.version, submissionKey: key(), ...more },
    caller,
  );
}

/** Saves the same mark for every student in every part, except where something else is said. */
export async function saveMarks(
  id: string,
  caller: Caller,
  { marks = 8, entries }: { marks?: number; entries?: MarksDraftInput['entries'] } = {},
) {
  const register = await registerOf(id, caller);
  return put(
    `/examinations/marks/${id}/draft`,
    {
      version: register.summary.version,
      entries:
        entries ??
        register.entries.map(({ student }) => ({
          studentId: student.id,
          components: register.components.map((item) => ({
            componentId: item.id,
            state: 'present',
            marks,
          })),
        })),
    },
    caller,
  );
}

const names = (en: string) => ({ en, bn: 'পরীক্ষামূলক' });

export const newExam = (more: Partial<ExamConfig> = {}): ExamInput => ({
  submissionKey: key(),
  name: names('Test of the tests'),
  typeId: 'ext_class-test',
  yearId: 'year-2026',
  termId: 'term-2026-3',
  gradingRevision: 1,
  templateId: 'gpa-5',
  sectionIds: ['c9-a', 'c9-b'],
  startsOn: '2026-12-13',
  endsOn: '2026-12-17',
  marksOpenOn: '2026-12-13',
  marksCloseOn: '2026-12-18',
  approvalsNeeded: 1,
  invigilatorsPerRoom: 1,
  subjects: [
    {
      id: 'new-maths',
      subjectId: 'mathematics',
      classId: 'c9',
      sectionIds: ['c9-a', 'c9-b'],
      optional: false,
      weight: 1,
      passPercent: null,
      combine: 'marks',
      components: [
        {
          id: 'new-maths-written',
          name: names('Written'),
          kind: 'theory',
          maxMarks: 20,
          passMarks: null,
          weight: 0,
        },
      ],
    },
  ],
  ...more,
});

export const session = (more: object = {}) => ({
  id: 'new-session',
  examSubjectId: 'new-maths',
  componentIds: ['new-maths-written'],
  sectionIds: ['c9-a', 'c9-b'],
  date: '2026-12-14',
  startsAt: '09:00',
  endsAt: '10:00',
  roomIds: ['room-501'],
  ...more,
});

export const created = async (more: Partial<ExamConfig> = {}, caller: Caller = rafiqul) =>
  ok(post('/examinations/exams', newExam(more), caller), 201) as Promise<ExamDetail>;
