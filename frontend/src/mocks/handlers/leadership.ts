import { http, HttpResponse } from 'msw';
import type {
  ApprovalCentrePage,
  ApprovalState,
  FinanceExport,
  LeadershipArea,
  LeadershipExportRequest,
  LeadershipMetric,
  LeadershipOverview,
  LeadershipPeriod,
  LeadershipReport,
  LocalizedText,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { plainTaka } from '@/platform/finance/money';
import { reachesAssets } from '@/platform/assets/access';
import { today } from '../clock';
import { overviewOf as assetOverviewOf } from '../data/asset-views';
import { audit } from '../data/audit';
import {
  approvalDetail,
  approvalDomains,
  approvalItems,
  approvalStates,
} from '../data/leadership/approvals';
import { inside, periods, spanOf, type Wanted } from '../data/leadership/period';
import {
  areas,
  areasFor,
  choicesFor,
  mayExport,
  metric,
  reportOf,
  type Place,
} from '../data/leadership/reports';
import { measureNames, tableNames } from '../data/leadership/words';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import {
  fieldsProblem,
  missing,
  open,
  outOfScope,
  paginate,
  problem,
  queryOf,
  url,
  type Context,
} from '../http';
import * as shape from '../rules/shape';

type Info = Parameters<typeof open>[0] & { params: object };

const reading = (path: string, answer: (context: Context, info: Info) => object) =>
  http.get(url(path), async (info) => {
    const context = await open(info, 'leadership.view', { everywhere: false });
    if (context instanceof Response) return context;
    const result = answer(context, info);
    return result instanceof Response ? result : HttpResponse.json(result);
  });

/** The days and the section a request is about, or what is wrong with them. */
function placeOf(
  data: Dataset,
  { session }: Context,
  wanted: Wanted & { sectionId: string | null },
  area?: LeadershipArea,
): Place | Response {
  const span = spanOf(data, wanted);
  if ('wrong' in span) return fieldsProblem({ [span.wrong]: 'malformed' });
  const { sectionId } = wanted;
  // One answer for "not led by you" and "does not exist", so sections cannot be probed.
  const known =
    !sectionId || choicesFor(data, session, area).some((section) => section.id === sectionId);
  return known ? { span, sectionId } : outOfScope();
}

const wantedFrom = (request: Request) => {
  const query = queryOf(request);
  return {
    period: (query.get('period') ?? 'month') as LeadershipPeriod,
    from: query.get('from') || null,
    to: query.get('to') || null,
    sectionId: query.get('sectionId') || null,
  };
};

/** Figures that have no report of their own. */
function otherMetrics(data: Dataset, { session }: Context, { span }: Place): LeadershipMetric[] {
  const found: LeadershipMetric[] = [];
  if (reachesAssets(session, 'assets.view')) {
    const overview = assetOverviewOf(data, session);
    found.push(
      metric('assets', 'assets_in_use', 'count', overview.inUse),
      metric('assets', 'assets_missing', 'count', overview.missing, {
        attention: overview.missing > 0,
      }),
      metric('assets', 'assets_damaged', 'count', overview.damaged, {
        attention: overview.damaged > 0,
      }),
    );
  }
  // Only reports that a person approved and published. Drafts of the assistant are never counted.
  if (canEverywhere(session, 'ai.reports')) {
    const published = data.aiDrafts.filter(
      (row) =>
        row.tool === 'guardian_report' &&
        row.status === 'published' &&
        inside(row.publication?.publishedAt, span),
    ).length;
    found.push(metric('ai', 'reports_published', 'count', published));
  }
  return found;
}

function overview(data: Dataset, context: Context, wanted: ReturnType<typeof wantedFrom>) {
  const { session } = context;
  const place = placeOf(data, context, wanted);
  if (place instanceof Response) return place;
  const found = areas.flatMap((area) => {
    // With one section chosen, figures of the whole school would only mislead.
    if (place.sectionId && !['academic', 'attendance', 'discipline'].includes(area)) return [];
    const report = reportOf(area, data, session, place);
    return report ? [{ area, report }] : [];
  });
  const metrics = [
    ...found.flatMap(({ report }) => report.metrics),
    ...(place.sectionId ? [] : otherMetrics(data, context, place)),
  ];
  const pending = approvalItems(data, session, 'pending');
  const answer: LeadershipOverview = {
    today: today(),
    period: wanted.period,
    ...place.span,
    whole: canEverywhere(session, 'leadership.view'),
    sections: choicesFor(data, session),
    sectionId: place.sectionId,
    metrics,
    exceptions: metrics.filter((item) => item.attention),
    trend: found.find(({ area }) => area === 'attendance')?.report.trend ?? null,
    approvals: {
      pending: pending.length,
      decidable: pending.filter((item) => item.mayDecide || (item.onRecord && !item.blocked))
        .length,
      oldest: pending.slice(0, 5),
    },
  };
  return answer;
}

function report(
  data: Dataset,
  context: Context,
  area: LeadershipArea,
  wanted: ReturnType<typeof wantedFrom>,
): LeadershipReport | Response {
  const { session } = context;
  const mine = areasFor(data, session);
  if (!mine.includes(area)) return problem(403, 'forbidden', `No access to ${area} figures`);
  const place = placeOf(data, context, wanted, area);
  if (place instanceof Response) return place;
  const found = reportOf(area, data, session, place);
  if (!found) return outOfScope();
  return {
    area,
    areas: mine,
    period: wanted.period,
    ...place.span,
    whole: canEverywhere(session, 'leadership.view'),
    sections: choicesFor(data, session, area),
    sectionId: place.sectionId,
    ...found,
    mayExport: mayExport(data, session, area, place.sectionId),
  };
}

const cell = (value: number | null, unit: string) =>
  value === null ? '' : unit === 'money' ? plainTaka(value) : String(value);

export const leadershipHandlers = [
  reading('/leadership/overview', (context, { request }) => {
    const wrong = filtersOf(request, { period: periods }, ['from', 'to']);
    return wrong ?? overview(context.read(), context, wantedFrom(request));
  }),

  reading('/leadership/reports/:area', (context, { request, params }) => {
    const { area } = params as { area: LeadershipArea };
    if (!areas.includes(area)) return missing();
    const wrong = filtersOf(request, { period: periods }, ['from', 'to']);
    return wrong ?? report(context.read(), context, area, wantedFrom(request));
  }),

  http.post(url('/leadership/exports'), async (info) => {
    const context = await open(info, 'leadership.view', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await shape.bodyAs<LeadershipExportRequest>(info.request, {
      area: shape.oneOf(areas),
      period: shape.oneOf(periods),
      from: shape.nullable(shape.day),
      to: shape.nullable(shape.day),
      sectionId: shape.nullable(shape.id),
    });
    if (body instanceof Response) return body;
    return context.change((data) => {
      const found = report(data, context, body.area, body);
      if (found instanceof Response) return found;
      if (!found.mayExport) return problem(403, 'forbidden', `May not export ${body.area} figures`);
      // Tables have different columns, so every figure gets a line of its own with its name.
      const rows = found.tables.flatMap((table) =>
        table.rows.flatMap((row) =>
          table.columns.map(({ key, unit }, index) => [
            tableNames[table.key].en,
            row.name.en,
            measureNames[key].en,
            cell(row.values[index] ?? null, unit),
          ]),
        ),
      );
      const total: LocalizedText = { en: 'Total', bn: 'মোট' };
      const name = `${body.area}, ${found.from} – ${found.to}`;
      audit(data, context.session, {
        action: 'created',
        resource: 'leadership_export',
        resourceId: body.area,
        resourceName: { en: name, bn: name },
      });
      const file: FinanceExport = {
        fileName: `${body.area}-${found.from}-${found.to}.csv`,
        columns: [
          { en: 'Table', bn: 'সারণি' },
          { en: 'Name', bn: 'নাম' },
          { en: 'Figure', bn: 'পরিমাপ' },
          { en: 'Value', bn: 'মান' },
        ],
        rows: [
          ...found.metrics.map(({ key, unit, value }) => [
            total.en,
            '',
            measureNames[key].en,
            cell(value, unit),
          ]),
          ...rows,
        ],
      };
      return HttpResponse.json(file);
    });
  }),

  reading('/approval-centre', (context, { request }) => {
    const wrong = filtersOf(request, { state: approvalStates, domain: approvalDomains }, []);
    if (wrong) return wrong;
    const query = queryOf(request);
    const everything = context.empty ? [] : approvalItems(context.read(), context.session);
    const q = query.get('q')?.trim().toLowerCase();
    const state = query.get('state') as ApprovalState | null;
    const items = everything.filter(
      (item) =>
        (!state || item.state === state) &&
        (!query.get('domain') || item.domain === query.get('domain')) &&
        (!q ||
          [item.reference, item.reason, ...[item.title, item.requestedBy].flatMap(Object.values)]
            .join(' ')
            .toLowerCase()
            .includes(q)),
    );
    const waiting = approvalDomains.flatMap((domain) => {
      const count = everything.filter(
        (item) => item.domain === domain && item.state === 'pending',
      ).length;
      return count > 0 ? [{ domain, count }] : [];
    });
    return { ...paginate(items, request), waiting } satisfies ApprovalCentrePage;
  }),

  reading('/approval-centre/:kind/:recordId', (context, { params }) => {
    const { kind, recordId } = params as Record<string, string>;
    return approvalDetail(context.read(), context.session, kind!, recordId!) ?? missing();
  }),
];
