// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AttendanceSummary, LeadershipReport } from '@/api/types';
import { roleTemplates } from '@/mocks/access';
import { expectToMatch } from './contract-check';
import { setUpMockApi } from './mock-api';
import { change, data, get, post, refused } from './phase-03';
import { ok } from './phase-06';
import { farhana, lutfor, mahbub, nasrin, nurjahan, overview, shirin } from './phase-13';

setUpMockApi();

const areas = ['academic', 'attendance', 'discipline', 'finance', 'inventory', 'staff'];
const report = (area: string, query = '', caller = mahbub): Promise<LeadershipReport> =>
  ok(get(`/leadership/reports/${area}?${query}`, caller));
const valueOf = (
  { metrics }: { metrics: readonly { key: string; value: number | null }[] },
  key: string,
) => metrics.find((metric) => metric.key === key)?.value;

describe('the figures of the heads', () => {
  it.each(['day', 'week', 'month'])('follow the contract for one %s', async (period) => {
    const answer = await get(`/leadership/overview?period=${period}`, mahbub);
    expectToMatch(answer.body, '/leadership/overview', 'get', 200);
    for (const area of areas) {
      const found = await get(`/leadership/reports/${area}?period=${period}`, mahbub);
      expectToMatch(found.body, '/leadership/reports/{area}', 'get', 200);
    }
  });

  it('say the same as the page each area has', async () => {
    const days = 'from=2026-11-01&to=2026-11-17';
    const summary = await ok<AttendanceSummary>(
      get(`/attendance/summary?${days}&sectionId=c9-b`, mahbub),
    );
    const attendance = await report('attendance', `period=custom&${days}&sectionId=c9-b`);
    expect(valueOf(attendance, 'attendance_rate')).toBe(summary.tally.percent);
    expect(valueOf(await report('finance'), 'outstanding')).toBe(
      valueOf(await overview(mahbub), 'outstanding'),
    );
  });

  it('are refused to people who do not lead', async () => {
    for (const caller of [nasrin, shirin]) {
      expect((await get('/leadership/overview', caller)).status).toBe(403);
      expect((await get('/leadership/reports/finance', caller)).status).toBe(403);
      expect((await get('/approval-centre', caller)).status).toBe(403);
    }
  });

  it('never show another school', async () => {
    const before = await overview(mahbub);
    change((other) => {
      other.disciplineCases = [];
      other.notices = [];
    }, 'shapla');
    expect(await overview(mahbub)).toEqual(before);
    const visit = await get('/leadership/overview', { ...mahbub, tenant: 'shapla' });
    expect(visit.status).toBe(403);
  });
});

describe('an assistant head', () => {
  it('counts the own shift only', async () => {
    const [morning, day, all] = await Promise.all(
      [nurjahan, lutfor, mahbub].map((who) => overview(who)),
    );
    expect([morning!.whole, day!.whole, all!.whole]).toEqual([false, false, true]);
    const own = new Set(morning!.sections.map(({ id }) => id));
    expect(day!.sections.some(({ id }) => own.has(id))).toBe(false);
    expect(valueOf(morning!, 'incidents')! + valueOf(day!, 'incidents')!).toBe(
      valueOf(all!, 'incidents'),
    );
  });

  it('finds no figure of an area that belongs to the whole school', async () => {
    const found = await overview(nurjahan);
    expect([...new Set(found.metrics.map(({ domain }) => domain))].sort()).toEqual([
      'academic',
      'attendance',
      'discipline',
    ]);
    for (const area of ['finance', 'inventory', 'staff']) {
      expect((await get(`/leadership/reports/${area}`, nurjahan)).status).toBe(403);
    }
  });

  it('cannot ask for a section of the other shift', async () => {
    const own = await get('/leadership/reports/attendance?sectionId=c9-b', nurjahan);
    expect(own.status).toBe(200);
    for (const path of ['/leadership/reports/attendance', '/leadership/overview']) {
      const other = await get(`${path}?sectionId=c9-c`, nurjahan);
      expect(other.status).toBeGreaterThanOrEqual(400);
      expect(other.body.metrics).toBeUndefined();
    }
  });

  it('loses the figures together with the permission', async () => {
    change((school) => {
      school.roleOverrides.assistant_head = roleTemplates.assistant_head.filter(
        (name) => name !== 'leadership.view',
      );
    });
    expect((await get('/leadership/overview', nurjahan)).status).toBe(403);
  });
});

describe('the period', () => {
  it.each([
    ['period=year'],
    ['period=custom'],
    ['period=custom&from=2026-11-10&to=2026-11-01'],
    ['period=custom&from=2026-01-01&to=2026-11-01'],
    ['period=day&from=2026-02-30'],
  ])('is refused when it cannot be counted: %s', async (query) => {
    const { status } = await get(`/leadership/reports/attendance?${query}`, mahbub);
    expect([400, 422]).toContain(status);
  });

  it('only counts its own days', async () => {
    const found = await report('attendance', 'period=custom&from=2026-11-08&to=2026-11-12');
    expect([found.from, found.to]).toEqual(['2026-11-08', '2026-11-12']);
    const points = found.trend!.points;
    expect(points[0]!.from >= found.from && points.at(-1)!.to <= found.to).toBe(true);
  });
});

describe('a file with the figures', () => {
  const body = { area: 'finance', period: 'month', from: null, to: null, sectionId: null };

  it('has the same rows and is written down in the history', async () => {
    const answer = await post('/leadership/exports', body, mahbub);
    expect(answer.status).toBe(200);
    expectToMatch(answer.body, '/leadership/exports', 'post', 200);
    const last = data().audit[0]!;
    expect([last.action, last.resourceId]).toEqual(['created', 'finance']);
  });

  it('is refused without the right to take records away', async () => {
    change((school) => {
      // This principal is an administrator of the school as well.
      for (const role of ['principal', 'school_admin'] as const) {
        school.roleOverrides[role] = roleTemplates[role].filter(
          (name) => name !== 'finance.export',
        );
      }
    });
    expect((await report('finance')).mayExport).toBe(false);
    await refused(() => post('/leadership/exports', body, mahbub), 403);
    await refused(() => post('/leadership/exports', body, nurjahan), 403);
  });
});

it('the administration sees what the principal sees', async () => {
  const [one, two] = [await overview(farhana), await overview(mahbub)];
  expect(one.metrics).toEqual(two.metrics);
});
