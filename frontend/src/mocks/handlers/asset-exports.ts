import { http, HttpResponse } from 'msw';
import type {
  AssetExportRequest,
  AssetReportKind,
  FinanceExport,
  Grant,
  LocalizedText,
} from '@/api/types';
import { reachesCampus } from '@/platform/assets/access';
import { plainTaka } from '@/platform/finance/money';
import { today } from '../clock';
import { assetBy, custodianName, departmentNames, placeName } from '../data/asset-work';
import {
  assetFor,
  assetsFor,
  disposalView,
  eventView,
  maintenanceView,
  verificationLineView,
} from '../data/asset-views';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, open, url, type Context } from '../http';
import * as shape from '../rules/shape';
import { allowedTo, write } from './asset-commands';
import {
  disposalsFor,
  disposalStatuses,
  jobKinds,
  jobsFor,
  jobStatuses,
  verificationsFor,
  verificationStatuses,
} from './asset-processes';
import { eventKinds, eventsFor, registerChoices } from './asset-register';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
type File = Omit<FinanceExport, 'fileName'>;
/** A file is no way around the limits of a list. Whoever needs more narrows the filters. */
const mostRows = 5_000;

const reports = ['register', 'custody', 'maintenance', 'verification', 'disposals', 'history'];
const allowedFilters: Record<AssetReportKind, readonly string[]> = {
  register: [
    'q',
    ...Object.keys(registerChoices),
    'categoryId',
    'campusId',
    'roomId',
    'custodianId',
  ],
  custody: ['q', 'department', 'campusId', 'roomId', 'categoryId'],
  maintenance: ['q', 'status', 'kind'],
  verification: ['status'],
  disposals: ['q', 'status'],
  history: ['q', 'kind', 'from', 'to'],
};

const assetColumns = [text('Tag', 'ট্যাগ'), text('Asset', 'সম্পদ')];
const day = (moment: string | null) => moment?.slice(0, 10) ?? '';
const taka = (amount: number | null) => (amount === null ? '' : plainTaka(amount));

function rowsFor(
  data: Dataset,
  context: Context,
  report: AssetReportKind,
  params: URLSearchParams,
): File | Response {
  const { session } = context;
  const request = new Request(`https://school.invalid/?${params.toString()}`);
  // Without the permission for the whole school the columns are left out, not only emptied.
  const costs = reachesCampus(session, 'assets.costs', '');
  const money = (...columns: LocalizedText[]) => (costs ? columns : []);
  const amounts = (...values: (number | null)[]) => (costs ? values.map(taka) : []);
  switch (report) {
    case 'register': {
      const wrong = filtersOf(request, registerChoices, []);
      if (wrong) return wrong;
      if (params.get('sort') === 'value') {
        const denied = allowedTo('assets.costs')(context);
        if (denied) return denied;
      }
      return {
        columns: [
          ...assetColumns,
          text('Category', 'ধরন'),
          text('Serial number', 'সিরিয়াল নম্বর'),
          text('Status', 'অবস্থা'),
          text('Condition', 'মান'),
          text('Department', 'বিভাগ'),
          text('Place', 'অবস্থান'),
          text('Held by', 'কার কাছে'),
          text('Acquired on', 'প্রাপ্তির তারিখ'),
          ...money(text('Cost', 'মূল্য'), text('Estimated value', 'আনুমানিক বর্তমান মূল্য')),
        ],
        rows: assetsFor(data, session, params).map((asset) => {
          const row = assetBy(data, asset.id)!;
          const held = row.custodies.find((item) => item.endedAt === null);
          return [
            asset.tag,
            asset.name.en,
            asset.category.name.en,
            asset.serialNumber,
            asset.status,
            asset.condition,
            departmentNames[asset.department].en,
            placeName(data, row).en,
            held ? custodianName(data, held).en : '',
            asset.acquiredOn,
            ...amounts(asset.costMinor, asset.estimatedValueMinor),
          ];
        }),
      };
    }
    case 'custody': {
      const wrong = filtersOf(request, { department: registerChoices.department }, []);
      if (wrong) return wrong;
      return {
        columns: [
          ...assetColumns,
          text('Given to', 'যাকে দেওয়া হয়েছে'),
          text('From', 'শুরু'),
          text('Until', 'শেষ'),
          text('Confirmed on', 'নিশ্চিত করার তারিখ'),
          text('Purpose', 'উদ্দেশ্য'),
        ],
        rows: assetsFor(data, session, params).flatMap(({ id, tag, name }) =>
          assetBy(data, id)!.custodies.map((item) => [
            tag,
            name.en,
            custodianName(data, item).en,
            day(item.since),
            day(item.endedAt),
            day(item.acknowledgedAt),
            item.purpose,
          ]),
        ),
      };
    }
    case 'maintenance': {
      const wrong = filtersOf(request, { status: ['open', ...jobStatuses], kind: jobKinds }, []);
      if (wrong) return wrong;
      return {
        columns: [
          text('Number', 'নম্বর'),
          ...assetColumns,
          text('Kind', 'ধরন'),
          text('Status', 'অবস্থা'),
          text('Due on', 'নির্ধারিত তারিখ'),
          text('Finished on', 'শেষ হওয়ার তারিখ'),
          text('Work', 'কাজ'),
          text('Result', 'ফলাফল'),
          ...money(text('Estimated cost', 'আনুমানিক খরচ'), text('Cost', 'খরচ')),
        ],
        rows: jobsFor(data, context, params).map((job) => {
          const row = maintenanceView(data, job, session);
          return [
            row.number,
            row.asset.tag,
            row.asset.name.en,
            row.kind,
            row.status,
            row.dueOn ?? '',
            row.completedOn ?? '',
            row.description,
            row.result,
            ...amounts(row.estimatedCostMinor, row.costMinor),
          ];
        }),
      };
    }
    case 'verification': {
      const wrong = filtersOf(request, { status: verificationStatuses }, []);
      if (wrong) return wrong;
      return {
        columns: [
          text('Check', 'যাচাই'),
          text('Status', 'অবস্থা'),
          ...assetColumns,
          text('Found', 'ফলাফল'),
          text('Note', 'মন্তব্য'),
          text('Checked on', 'যাচাইয়ের তারিখ'),
          text('Settled as', 'নিষ্পত্তি'),
          text('Settled on', 'নিষ্পত্তির তারিখ'),
        ],
        rows: verificationsFor(data, context, params).flatMap((check) =>
          check.lines
            .filter((line) => assetFor(data, session, line.assetId))
            .map((item) => {
              const line = verificationLineView(data, item);
              return [
                check.number,
                check.status,
                line.asset.tag,
                line.asset.name.en,
                line.finding ?? '',
                line.note,
                day(line.checkedAt),
                line.resolution ?? '',
                day(line.resolvedAt),
              ];
            }),
        ),
      };
    }
    case 'disposals': {
      const wrong = filtersOf(request, { status: disposalStatuses }, []);
      if (wrong) return wrong;
      return {
        columns: [
          text('Number', 'নম্বর'),
          ...assetColumns,
          text('Method', 'পদ্ধতি'),
          text('Status', 'অবস্থা'),
          text('Reason', 'কারণ'),
          text('Asked by', 'আবেদনকারী'),
          text('Asked on', 'আবেদনের তারিখ'),
          text('Decided by', 'সিদ্ধান্তদাতা'),
          text('Decided on', 'সিদ্ধান্তের তারিখ'),
          ...money(text('Cost', 'মূল্য')),
        ],
        rows: disposalsFor(data, context, params).map((item) => {
          const row = disposalView(data, item, session);
          return [
            row.number,
            row.asset.tag,
            row.asset.name.en,
            row.method,
            row.status,
            row.reason,
            row.requestedBy.name.en,
            day(row.requestedAt),
            row.decidedBy?.name.en ?? '',
            day(row.decidedAt),
            ...amounts(row.costMinor),
          ];
        }),
      };
    }
    case 'history': {
      const wrong = filtersOf(request, { kind: eventKinds }, ['from', 'to']);
      if (wrong) return wrong;
      return {
        columns: [
          text('Date', 'তারিখ'),
          ...assetColumns,
          text('What happened', 'কী হয়েছে'),
          text('By', 'কে করেছেন'),
          text('From', 'আগে'),
          text('To', 'পরে'),
          text('Note', 'মন্তব্য'),
        ],
        rows: eventsFor(data, context, params).map((item) => {
          const row = eventView(data, item);
          return [
            day(row.at),
            row.asset.tag,
            row.asset.name.en,
            row.kind,
            row.by.name.en,
            row.from?.en ?? '',
            row.to?.en ?? '',
            row.note,
          ];
        }),
      };
    }
  }
}

/**
 * A file holds only what this person may both see and take away. So for the time of the export they
 * see no campus where they may not export.
 */
function exportsOnly(context: Context, data: Dataset): Context {
  const { session } = context;
  if (reachesCampus(session, 'assets.export', '') || !session.membership) return context;
  const grants: Grant[] = [
    ...session.membership.grants.filter(({ permission }) => permission !== 'assets.view'),
    ...data.campuses
      .filter(({ id }) => reachesCampus(session, 'assets.view', id))
      .filter(({ id }) => reachesCampus(session, 'assets.export', id))
      .map(({ id }): Grant => ({
        permission: 'assets.view',
        scope: { kind: 'campus', campusId: id },
      })),
  ];
  return { ...context, session: { ...session, membership: { ...session.membership, grants } } };
}

export const assetExportHandlers = [
  http.post(url('/assets/exports'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const denied = allowedTo('assets.export')(context);
    if (denied) return denied;
    const body = await shape.bodyAs<AssetExportRequest>(info.request, {
      report: shape.oneOf(reports),
      filters: (value, at, fields) => {
        if (typeof value !== 'object' || value === null || Array.isArray(value)) {
          fields[at] = value === undefined ? 'required' : 'malformed';
        } else if (Object.values(value).some((item) => typeof item !== 'string')) {
          fields[at] = 'malformed';
        }
      },
    });
    if (body instanceof Response) return body;
    const { report, filters } = body;
    // A filter that means nothing would be ignored, and the file would hold more than was asked for.
    const strange = Object.keys(filters).find((key) => !allowedFilters[report].includes(key));
    if (strange) return fieldsProblem({ filters: 'malformed' });
    return context.change((data) => {
      const file = rowsFor(data, exportsOnly(context, data), report, new URLSearchParams(filters));
      if (file instanceof Response) return file;
      if (file.rows.length > mostRows) return fieldsProblem({ filters: 'too_many' });
      const fileName = `assets-${report}-${today()}.csv`;
      write({ data, context }, 'asset_export', { id: fileName, name: fileName }, 'created', {
        why: `${report}, ${file.rows.length}`,
      });
      return HttpResponse.json({ fileName, ...file } satisfies FinanceExport);
    });
  }),
];
