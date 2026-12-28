// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ClearanceReview, DisciplineCase, WarningPolicy } from '@/api/types';
import { clock } from '@/mocks/clock';
import { setUpMockApi } from './mock-api';
import { change, data, get, nasrin, post, principal } from './phase-03';
import { sadia, today } from './phase-04';
import {
  atAssistantHead,
  atClassTeacher,
  atPrincipal,
  caseOf,
  done,
  incident,
  newKey,
  nurjahan,
  reported,
  step,
  tahmidId,
} from './phase-05';

/** What the independent review of Phase 05 found. Each of these answered differently before. */
setUpMockApi();

/** Sends something that has to be refused, and makes sure that no record at all has changed. */
async function untouched(send: () => ReturnType<typeof post>, status: number) {
  const before = JSON.stringify(data());
  const answer = await send();
  expect(answer.status, JSON.stringify(answer.body)).toBe(status);
  expect(JSON.stringify(data())).toBe(before);
  return answer.body.fields;
}

describe('a case with support that still goes on', () => {
  const start = (id: string, caller = nasrin) =>
    done(
      id,
      'interventions',
      { kind: 'mentoring', plan: 'A talk each week.', followUpOn: today },
      caller,
    );
  const close = (kase: DisciplineCase, outcome: string, caller = nasrin) =>
    done(
      kase.summary.id,
      `interventions/${kase.interventions.find((item) => item.mayClose)!.id}/outcome`,
      { outcome, note: 'We looked back together.' },
      caller,
    );
  const resolve = (id: string, caller = nasrin, outcome = 'improved') =>
    step(id, 'resolution', { outcome, reason: 'The work is here.' }, caller);

  it('is not resolved before the support has a result', async () => {
    const { summary, may } = await atClassTeacher();
    expect(may.resolve).toBe(true);
    const helped = await start(summary.id);
    expect(helped.may.resolve).toBe(false);

    for (const outcome of ['improved', 'recorded_in_error']) {
      expect(await untouched(() => resolve(summary.id, nasrin, outcome), 409)).toEqual({
        intervention: 'still_open',
      });
    }
    const after = await caseOf(summary.id, nasrin);
    expect(after.summary.state).toBe('open');
    expect(after.interventions).toEqual(helped.interventions);
    expect(after.timeline).toEqual(helped.timeline);

    const closed = await close(after, 'improved');
    expect(closed.may.resolve).toBe(true);
    const answer = await resolve(summary.id);
    expect(answer.status).toBe(200);
    expect(answer.body.summary.state).toBe('resolved');
    expect(answer.body.interventions).toEqual(closed.interventions);
  });

  it('waits for every support, also one from an earlier level', async () => {
    const { summary } = await atClassTeacher();
    await start(summary.id);
    await start(summary.id);
    // A review that is overdue lets the case go up while the support goes on.
    change((all) => {
      all.disciplineCases.find((row) => row.id === summary.id)!.reviewBy = '2026-11-16';
    });
    await done(summary.id, 'escalations', { toLevel: 3, reason: 'More help is needed.' }, nasrin);
    const above = await caseOf(summary.id, nurjahan);
    expect(above.may.resolve).toBe(false);
    expect(await untouched(() => resolve(summary.id, nurjahan), 409)).toEqual({
      intervention: 'still_open',
    });
    const one = await close(above, 'improved', nurjahan);
    expect(one.may.resolve).toBe(false);
    expect((await close(one, 'partly_improved', nurjahan)).may.resolve).toBe(true);
    expect((await resolve(summary.id, nurjahan)).status).toBe(200);
  });
});

describe('a clearance after the cases have changed', () => {
  const approved = (edit: Partial<WarningPolicy> = {}) =>
    change((all) => {
      for (const revision of all.policies.discipline) {
        if (revision.discipline?.warnings) {
          Object.assign(revision.discipline.warnings, { allowRestriction: true, ...edit });
        }
        revision.demonstration = false;
      }
    });
  const clearance = async (): Promise<ClearanceReview> =>
    (await get('/discipline/clearance?page=1&pageSize=50', principal)).body.items.find(
      (item: ClearanceReview) => item.student.id === tahmidId,
    );
  const send = async (path: string, body: object = {}) =>
    post(
      `/discipline/clearance/${tahmidId}/${path}`,
      {
        version: (await clearance()).version,
        submissionKey: newKey(),
        reason: 'Looked at everything.',
        ...body,
      },
      principal,
    );
  const decide = async (path: string, body: object = {}): Promise<ClearanceReview> => {
    const answer = await send(path, body);
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    return answer.body;
  };
  const another = () => reported({ description: 'The book was not brought to the lesson.' });

  it('asks again when a restricted student has another active case', async () => {
    approved();
    await atPrincipal();
    await decide('review');
    const restricted = await decide('decision', { decision: 'restrict' });
    expect(restricted.state).toBe('restricted');
    // Looking again changes nothing as long as the cases are the same.
    expect((await clearance()).state).toBe('restricted');

    await another();
    const after = await clearance();
    expect(after).toMatchObject({ state: 'review_required', activeCases: 2 });
    expect(after.history).toEqual(restricted.history);
    expect(after.may).toMatchObject({ review: true, clear: false, restrict: false });
    for (const decision of ['restrict', 'clear']) {
      const body = {
        version: after.version,
        submissionKey: newKey(),
        reason: 'As before.',
        decision,
      };
      expect(
        await untouched(
          () => post(`/discipline/clearance/${tahmidId}/decision`, body, principal),
          409,
        ),
      ).toEqual({ state: 'wrong_state' });
    }

    // Only a new review and a new decision restrict the student again.
    expect((await decide('review')).state).toBe('decision_pending');
    const again = await decide('decision', { decision: 'restrict' });
    expect(again.state).toBe('restricted');
    expect(again.history.map(({ kind }) => kind)).toEqual([
      'review_started',
      'restricted',
      'review_started',
      'restricted',
    ]);
  });

  it('asks again when the cases change during a review', async () => {
    approved();
    await atPrincipal();
    const started = await decide('review');
    await another();
    const after = await clearance();
    expect(after).toMatchObject({ state: 'review_required', history: started.history });
    const body = {
      version: after.version,
      submissionKey: newKey(),
      reason: 'Too late.',
      decision: 'restrict',
    };
    await untouched(() => post(`/discipline/clearance/${tahmidId}/decision`, body, principal), 409);
    expect((await decide('review')).state).toBe('decision_pending');
  });

  it('asks again when a case went up after the decision', async () => {
    approved({ clearanceFromLevel: 2 });
    const { summary } = await atAssistantHead();
    await decide('review');
    expect((await decide('decision', { decision: 'restrict' })).state).toBe('restricted');
    change((all) => {
      all.disciplineCases.find((row) => row.id === summary.id)!.reviewBy = '2026-11-16';
    });
    await done(summary.id, 'escalations', { toLevel: 4, reason: 'A decision is due.' }, nurjahan);
    expect((await clearance()).state).toBe('review_required');
  });

  it('keeps no restriction running after its cases have ended, and lifts none silently', async () => {
    approved();
    const { summary } = await atPrincipal();
    await decide('review');
    const restricted = await decide('decision', { decision: 'restrict' });
    await done(
      summary.id,
      'resolution',
      { outcome: 'recorded_in_error', reason: 'It was another student.' },
      principal,
    );
    expect(await clearance()).toMatchObject({
      state: 'review_required',
      activeCases: 0,
      history: restricted.history,
    });
    await decide('review');
    expect((await decide('decision', { decision: 'clear' })).state).toBe('clear');
  });

  it('asks again after a cleared student or an override, as it did before', async () => {
    approved();
    await atPrincipal();
    await decide('review');
    expect((await decide('decision', { decision: 'clear' })).state).toBe('clear');
    await another();
    expect((await clearance()).state).toBe('review_required');
    expect((await decide('override')).state).toBe('cleared_by_override');
    await reported({ description: 'The exercise book was left at home again.' });
    expect((await clearance()).state).toBe('review_required');
  });
});

describe('the dates of an academic year', () => {
  const year = () => {
    const { yearId } = data().sections.find((row) => row.id === 'c9-b')!;
    return data().years.find((row) => row.id === yearId)!;
  };
  const on = (occurredOn: string) =>
    post(
      '/discipline/incidents',
      incident({ occurredOn, reviewBy: clock.now.slice(0, 10), task: null }),
      sadia,
    );
  const move = (day: string) => (clock.now = clock.now.replace(today, day));

  it('leave out a day after its end, even while the year is still marked active', async () => {
    expect(year()).toMatchObject({ status: 'active', endsOn: '2026-12-31' });
    move('2027-01-05');
    for (const day of ['2027-01-01', '2027-01-05']) {
      expect(await untouched(() => on(day), 422)).toMatchObject({ occurredOn: 'outside_year' });
    }
    // The last day belongs to the year, and may still be written down afterwards.
    expect((await on('2026-12-31')).status).toBe(201);
  });

  it('leave out a day before its start, and a day ahead is still a day ahead', async () => {
    change((all) => {
      all.years.find((row) => row.id === year().id)!.startsOn = today;
    });
    expect(await untouched(() => on('2026-11-16'), 422)).toMatchObject({
      occurredOn: 'outside_year',
    });
    expect((await on(today)).status).toBe(201);
    expect(await untouched(() => on('2027-01-05'), 422)).toMatchObject({ occurredOn: 'future' });
  });
});
