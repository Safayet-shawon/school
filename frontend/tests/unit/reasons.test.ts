// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Application, PromotionCandidate, StudentProfile } from '@/api/types';
import { limits } from '@/shared/academic-planning/limits';
import { put, setUpMockApi, type Caller } from './mock-api';
import {
  admin,
  answerOf,
  applications,
  applied,
  data,
  enrolled,
  get,
  post,
  refused,
  reviewed,
  saved,
  student,
  text,
} from './phase-02';
import { variantsOf } from './request-shapes';

setUpMockApi();

/** One change that keeps the words of a person, ready to be sent. */
interface Case {
  /** The path as the contract writes it. */
  path: string;
  method?: 'post' | 'put';
  /** Takes the records to where the change is allowed, and gives the real path and a good body. */
  ready: () => Promise<{ path: string; body: object }>;
  field?: 'reason' | 'message' | 'note';
  /** Families send this one, without an account. */
  open?: boolean;
}

const tahmid = '/students/std_rajarbag_tahmid';
const profile = async () => (await get(tahmid)).body as StudentProfile;

/** An application whose review has begun. */
async function begun() {
  const row = await applied();
  const path = `${applications}/${row.id}`;
  const start = { version: 1, step: 'start', message: '', documents: [] };
  const { body } = await post(`${path}/review`, start);
  return { ...row, path, view: body as Application };
}

async function promotion() {
  const rows = (await get('/promotions/candidates?sectionId=c9-b&toYearId=year-2027')).body;
  const lines = (rows as PromotionCandidate[]).map((row) => row.suggested);
  return { fromYearId: 'year-2026', toYearId: 'year-2027', lines };
}

async function guardianLink() {
  const { studentId } = await enrolled();
  return data().guardianLinks.find((row) => row.studentId === studentId)!;
}

const file = { kind: 'previous_result', contentType: 'image/png', size: 5000 };

const cases: Record<string, Case> = {
  'pausing an admission': {
    path: '/admissions/cycles/{cycleId}/status',
    ready: async () => {
      const cycle = data().cycles.find((row) => row.status === 'published')!;
      return {
        path: `/admissions/cycles/${cycle.id}/status`,
        body: { version: cycle.version, status: 'paused' },
      };
    },
  },
  'correcting an application': {
    path: '/admissions/applications/{applicationId}',
    method: 'put',
    ready: async () => {
      const { path, view, input } = await begun();
      const changed = { ...input.student, address: 'House 2, invented address' };
      return { path, body: { version: view.version, student: changed } };
    },
  },
  'asking a family for something': {
    path: '/admissions/applications/{applicationId}/review',
    field: 'message',
    ready: async () => {
      const { path, view } = await begun();
      return {
        path: `${path}/review`,
        body: { version: view.version, step: 'ask', documents: ['birth_registration'] },
      };
    },
  },
  'refusing a document of an application': {
    path: '/admissions/applications/{applicationId}/documents/{documentId}',
    field: 'note',
    ready: async () => {
      const { path, view } = await begun();
      return {
        path: `${path}/documents/${view.files![0]!.id}`,
        body: { version: view.version, status: 'rejected' },
      };
    },
  },
  'planning an assessment': {
    path: '/admissions/applications/{applicationId}/assessments',
    field: 'note',
    ready: async () => {
      const { path, view } = await begun();
      return {
        path: `${path}/assessments`,
        body: { version: view.version, heldOn: '2026-11-20' },
      };
    },
  },
  'recording an assessment': {
    path: '/admissions/applications/{applicationId}/assessments/{assessmentId}',
    field: 'note',
    ready: async () => {
      const { path, view } = await begun();
      const { body } = await post(`${path}/assessments`, {
        version: view.version,
        heldOn: '2026-11-20',
        note: '',
      });
      return {
        path: `${path}/assessments/${body.assessments[0].id}`,
        body: { version: body.version, status: 'completed', score: 70 },
      };
    },
  },
  'rejecting an application': {
    path: '/admissions/applications/{applicationId}/decision',
    ready: async () => {
      const { path, version } = await reviewed();
      return {
        path: `${path}/decision`,
        body: { version, decision: 'rejected', exceptional: false },
      };
    },
  },
  'changing the enrollment rules': {
    path: '/enrollment-rules',
    method: 'put',
    ready: async () => {
      const { version, rollScope } = data().enrollmentRules;
      return { path: '/enrollment-rules', body: { version, rollScope, idPrefix: 'RPL-' } };
    },
  },
  'the answer of a family': {
    path: '/public/admissions/answers',
    field: 'note',
    open: true,
    ready: async () => {
      const { path, view, reference, input } = await begun();
      const asked = { kind: 'birth_registration', contentType: 'image/png', size: 5000 };
      const ask = {
        version: view.version,
        step: 'ask',
        message: 'Which school?',
        documents: [asked.kind],
      };
      expect((await post(`${path}/review`, ask)).status).toBe(200);
      const { dateOfBirth } = input.student;
      return {
        path: '/public/admissions/answers',
        body: { reference, dateOfBirth, documents: [asked] },
      };
    },
  },
  'correcting a student': {
    path: '/students/{studentId}',
    method: 'put',
    ready: async () => {
      const { version, personal, institutionalId } = await profile();
      const name = text('Tahmid Rahman Khan', 'তাহমিদ রহমান খান');
      return { path: tahmid, body: { version, name, personal, institutionalId } };
    },
  },
  'the status of a student': {
    path: '/students/{studentId}/status',
    ready: async () => ({
      path: `${tahmid}/status`,
      body: { version: (await profile()).version, status: 'inactive' },
    }),
  },
  'enrolling a student again': {
    path: '/students/{studentId}/enrollments',
    ready: async () => {
      let { version } = await profile();
      for (const status of ['inactive', 'active']) {
        const { body } = await post(`${tahmid}/status`, { version, status, reason: 'Moved' });
        version = body.version;
      }
      return {
        path: `${tahmid}/enrollments`,
        body: { version, sectionId: 'c9-b', sessionId: 'session-school-2026', roll: 88 },
      };
    },
  },
  'correcting an enrollment': {
    path: '/students/{studentId}/enrollments/{enrollmentId}',
    method: 'put',
    ready: async () => {
      const row = (await profile()).enrollments[0]!;
      return {
        path: `${tahmid}/enrollments/${row.id}`,
        body: { version: row.version, sectionId: row.placement.section.id, roll: 78 },
      };
    },
  },
  'refusing a document of a student': {
    path: '/students/{studentId}/documents/{documentId}',
    field: 'note',
    ready: async () => {
      const { version } = await profile();
      const { body } = await post(`${tahmid}/documents`, { version, ...file });
      const added = data().documents.at(-1)!;
      return {
        path: `${tahmid}/documents/${added.id}`,
        body: { version: body.version, status: 'rejected' },
      };
    },
  },
  'adding an achievement': {
    path: '/students/{studentId}/achievements',
    field: 'note',
    ready: async () => ({
      path: `${tahmid}/achievements`,
      body: {
        version: (await profile()).version,
        title: text('Drawing prize', 'আঁকার পুরস্কার'),
        kind: 'culture',
        awardedOn: '2026-10-01',
      },
    }),
  },
  'withdrawing an achievement': {
    path: '/students/{studentId}/achievements/{achievementId}/withdraw',
    ready: async () => {
      const { body } = await post(`${tahmid}/achievements`, {
        version: (await profile()).version,
        title: text('Drawing prize', 'আঁকার পুরস্কার'),
        kind: 'culture',
        awardedOn: '2026-10-01',
        note: '',
      });
      const [row] = (body as StudentProfile).achievements;
      return {
        path: `${tahmid}/achievements/${row!.id}/withdraw`,
        body: { version: row!.version },
      };
    },
  },
  'verifying a guardian': {
    path: '/guardian-links/{linkId}/verification',
    field: 'note',
    ready: async () => {
      const link = await guardianLink();
      return {
        path: `/guardian-links/${link.id}/verification`,
        body: {
          version: link.version,
          decision: 'verified',
          method: 'court_order',
          existing: false,
          institutionalId: 'GRD-7001',
          start: 'active',
        },
      };
    },
  },
  'ending the access of a guardian': {
    path: '/guardian-links/{linkId}/revocation',
    ready: async () => {
      const link = data().guardianLinks.find((row) => row.status === 'verified')!;
      return {
        path: `/guardian-links/${link.id}/revocation`,
        body: { version: link.version, basis: 'court_order' },
      };
    },
  },
  'cancelling a promotion': {
    path: '/promotions/{promotionId}/cancellation',
    ready: async () => {
      const { body } = await post('/promotions', await promotion());
      return { path: `/promotions/${body.id}/cancellation`, body: { version: 1 } };
    },
  },
};

const letters = (count: number) => 'ক'.repeat(count);

describe.each(Object.entries(cases))(
  'a reason for %s',
  (_, { path: pattern, method = 'post', ready, field = 'reason', open }) => {
    const send = async (path: string, body: object, caller: Caller = open ? {} : admin) =>
      method === 'post' ? post(path, body, caller) : answerOf(await put(path, body, caller));

    it('is kept whole at the limit, and refused as a whole one letter over it', async () => {
      const { path, body } = await ready();
      const words = letters(limits.reason);
      const over = await refused(() => send(path, { ...body, [field]: `${words}ক` }), 422);
      expect(over.body).toMatchObject({
        code: 'validation_failed',
        fields: { [field]: 'too_long' },
      });
      // Spaces are letters too, as they are for the contract.
      await refused(() => send(path, { ...body, [field]: `${words} ` }), 422);
      expect(saved()).not.toContain(words);

      const done = await send(path, { ...body, [field]: words });
      expect(done.status).toBeLessThan(300);
      expect(saved()).toContain(`"${words}"`);
    });

    it('is refused when it is no text', async () => {
      const { path, body } = await ready();
      for (const value of [7, true, { en: 'x' }, ['x']]) {
        const answer = await refused(() => send(path, { ...body, [field]: value }), 422);
        expect(answer.body.fields).toEqual({ [field]: 'malformed' });
      }
    });

    it('says nothing about its length to someone without the right to it', async () => {
      const { path, body } = await ready();
      const long = { ...body, [field]: letters(limits.reason + 1) };
      if (open) {
        // The wrong birthday has to look like an application that does not exist.
        await refused(() => send(path, { ...long, dateOfBirth: '2001-01-01' }), 404);
        return;
      }
      const answer = await refused(() => send(path, long, student), 403);
      expect(answer.body.fields).toBeUndefined();
    });

    it('has the same limit in the contract', async () => {
      const { body } = await ready();
      const { broken, atLimit } = variantsOf(pattern, method, { ...body, [field]: '' });
      expect(broken.map((item) => item.name)).toContain(`${field}: one letter too long`);
      const most = atLimit.find((item) => item.at === field)!.body as Record<string, string>;
      expect(most[field]).toHaveLength(limits.reason);
    });
  },
);

describe('the note of one line in a promotion', () => {
  it('names the line that is too long and saves no line, new or changed', async () => {
    const input = await promotion();
    const noted = (note: unknown) => ({
      ...input,
      lines: input.lines.map((line, index) => (index === 1 ? { ...line, note } : line)),
    });
    const long = await refused(() => post('/promotions', noted(letters(501))), 422);
    expect(long.body.fields).toEqual({ 'lines.1.note': 'too_long' });
    const wrong = await refused(() => post('/promotions', noted(7)), 422);
    expect(wrong.body.fields).toEqual({ 'lines.1.note': 'malformed' });

    const made = await post('/promotions', noted(letters(500)));
    expect(made.status).toBe(201);
    expect(made.body.lines[1].note).toBe(letters(500));

    const save = async (note: unknown) =>
      answerOf(
        await put(`/promotions/${made.body.id}`, { version: 1, lines: noted(note).lines }, admin),
      );
    const again = await refused(() => save(letters(501)), 422);
    expect(again.body.fields).toEqual({ 'lines.1.note': 'too_long' });
    expect((await save('Asked by the family')).body.lines[1].note).toBe('Asked by the family');
  });
});
