import type {
  AssetDisposalInput,
  AssetFindingInput,
  AssetMaintenanceDone,
  AssetMaintenanceInput,
  AssetMaintenanceStart,
  AssetResolutionInput,
  AssetVerificationInput,
  FinanceCommand,
  FinanceDecision,
  FinanceReasonCommand,
  LocalizedText,
  Permission,
} from '@/api/types';
import { reachesCampus } from '@/platform/assets/access';
import { clock, today } from '../clock';
import type {
  AssetDisposalRow,
  AssetMaintenanceRow,
  AssetRow,
  AssetVerificationLineRow,
  AssetVerificationRow,
} from '../data/asset-types';
import {
  assetBy,
  callOff,
  dispose,
  factsOf,
  finishWork,
  happened,
  incident,
  isLeaving,
  isOpen,
  lineFor,
  planWork,
  refuse,
  startWork,
} from '../data/asset-work';
import {
  assetFor,
  disposalView,
  isUnresolved,
  maintenanceView,
  verificationLineView,
  verificationView,
} from '../data/asset-views';
import { nextDocument } from '../data/ledger';
import { plain } from '../data/names';
import { no } from '../data/stock-work';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, paginate, queryOf, stale, type Context } from '../http';
import * as shape from '../rules/shape';
import {
  allowedTo,
  categoryProblems,
  command,
  condition,
  cost,
  department,
  maybeDay,
  note,
  placeProblems,
  reason,
  tell,
  write,
} from './asset-commands';
import { refused } from './exam-commands';
import { change, creation, doing, reading } from './finance-commands';
import { decisionShape, matches } from './inventory-commands';

const nowBy = (context: Context) => doing(context, clock.now);
const touch = (row: AssetRow) => void (row.version += 1);
const costRefused = ({ session }: Context, row: AssetRow, amount: number | null, field: string) =>
  amount !== null && !reachesCampus(session, 'assets.costs', row.campusId)
    ? fieldsProblem({ [field]: 'cost_hidden' })
    : null;

/* -------------------------------------------------------------- Maintenance */

export const jobStatuses = ['scheduled', 'reported', 'in_progress', 'completed', 'cancelled'];
export const jobKinds = ['preventive', 'repair', 'inspection'];

/** What is open first and by its date, then what is done, the newest first. */
export function jobsFor(data: Dataset, { session }: Context, params: URLSearchParams) {
  const [q, status, kind] = ['q', 'status', 'kind'].map((key) => params.get(key));
  return data.assets.maintenance
    .filter((job) => {
      const row = assetFor(data, session, job.assetId);
      if (!row || (kind && job.kind !== kind)) return false;
      if (status === 'open' ? !isOpen(job) : status && job.status !== status) return false;
      return matches(q!, job.number, row.tag, row.name.en, row.name.bn, job.provider);
    })
    .reverse()
    .sort((a, b) => {
      if (isOpen(a) !== isOpen(b)) return isOpen(a) ? -1 : 1;
      return isOpen(a) ? (a.dueOn ?? '').localeCompare(b.dueOn ?? '') : 0;
    });
}

const findJob = (data: Dataset, { session }: Context, { jobId }: Record<string, string>) => {
  const job = data.assets.maintenance.find((row) => row.id === jobId);
  return job && assetFor(data, session, job.assetId, 'assets.maintain') ? job : undefined;
};
const jobNamed = (job: AssetMaintenanceRow) => ({ id: job.id, name: job.number });
const jobSeen = ({
  data,
  context,
  row,
}: {
  data: Dataset;
  context: Context;
  row: AssetMaintenanceRow;
}) => maintenanceView(data, row, context.session);

const maintenance = [
  reading('/assets/maintenance', null, (context, request) => {
    const denied =
      allowedTo()(context) ??
      filtersOf(request, { status: ['open', ...jobStatuses], kind: jobKinds }, []);
    if (denied) return denied;
    const data = context.read();
    const rows = context.empty ? [] : jobsFor(data, context, queryOf(request));
    return paginate(
      rows.map((job) => maintenanceView(data, job, context.session)),
      request,
    );
  }),
  creation<AssetMaintenanceInput, AssetMaintenanceRow>({
    path: '/assets/maintenance',
    permission: null,
    allowed: allowedTo('assets.maintain'),
    shape: {
      assetId: shape.id,
      kind: shape.oneOf(jobKinds),
      description: reason,
      dueOn: maybeDay,
      provider: shape.words(120),
      repeatMonths: shape.nullable(shape.whole(1, 60)),
      estimatedCostMinor: cost,
      submissionKey: shape.submissionKey,
    },
    find: (data, context, id) => findJob(data, context, { jobId: id }),
    create: ({ data, context, body }) => {
      const row = assetFor(data, context.session, body.assetId, 'assets.maintain');
      if (!row) return fieldsProblem({ assetId: 'unknown' });
      const blocked = refuse(data, row, 'plan_maintenance');
      if (blocked) return refused(blocked);
      if (body.dueOn === null && body.kind !== 'repair')
        return fieldsProblem({ dueOn: 'required' });
      if (body.dueOn !== null && body.dueOn < today()) return fieldsProblem({ dueOn: 'past' });
      // A fault happens once. Only work that is planned comes round again.
      if (body.repeatMonths !== null && body.kind === 'repair') {
        return fieldsProblem({ repeatMonths: 'not_for_repairs' });
      }
      const hidden = costRefused(context, row, body.estimatedCostMinor, 'estimatedCostMinor');
      if (hidden) return hidden;
      const { assetId, kind, description, dueOn, provider, repeatMonths, estimatedCostMinor } =
        body;
      const job = planWork(
        data,
        { assetId, kind, description, dueOn, provider, repeatMonths, estimatedCostMinor },
        nowBy(context),
      );
      touch(row);
      write({ data, context }, 'asset_maintenance', jobNamed(job), 'created', {
        why: `${row.tag}: ${job.description}`,
      });
      if (kind === 'repair') {
        tell(
          data,
          {
            en: `Fault reported: ${row.name.en} (${row.tag})`,
            bn: `ত্রুটি জানানো হয়েছে: ${row.name.bn} (${row.tag})`,
          },
          { permission: 'assets.maintain', campusId: row.campusId },
          'asset_maintenance',
        );
      }
      return job;
    },
    view: jobSeen,
  }),
  change<AssetMaintenanceStart, AssetMaintenanceRow>({
    path: '/assets/maintenance/:jobId/start',
    permission: null,
    allowed: allowedTo('assets.maintain'),
    shape: { ...command, provider: shape.words(120) },
    find: findJob,
    refusal: ({ data, row: job }) => {
      if (job.status !== 'scheduled' && job.status !== 'reported') return no('status', 'state');
      const facts = factsOf(data, assetBy(data, job.assetId)!);
      if (facts.missing) return no('status', 'missing');
      if (facts.leaving) return no('status', 'disposal_open');
      return facts.inWork ? no('status', 'in_maintenance') : null;
    },
    versionOf: (job) => job.version,
    run: ({ data, context, body, row: job }) => {
      startWork(data, job, body.provider, nowBy(context));
      job.version += 1;
      touch(assetBy(data, job.assetId)!);
      write({ data, context }, 'asset_maintenance', jobNamed(job), 'status_changed', {
        changes: [{ field: 'status', before: null, after: plain('in_progress') }],
      });
    },
    view: jobSeen,
  }),
  change<AssetMaintenanceDone, AssetMaintenanceRow>({
    path: '/assets/maintenance/:jobId/completion',
    permission: null,
    allowed: allowedTo('assets.maintain'),
    shape: { ...command, completedOn: shape.day, result: reason, condition, costMinor: cost },
    find: findJob,
    refusal: ({ data, context, body, row: job }) => {
      if (job.status !== 'in_progress') return no('status', 'not_started');
      const row = assetBy(data, job.assetId)!;
      if (row.missing) return no('status', 'missing');
      if (body.completedOn > today()) return fieldsProblem({ completedOn: 'future' });
      if (body.completedOn < job.startedAt!.slice(0, 10)) {
        return fieldsProblem({ completedOn: 'before_start' });
      }
      return costRefused(context, row, body.costMinor, 'costMinor');
    },
    versionOf: (job) => job.version,
    run: ({ data, context, body, row: job }) => {
      finishWork(data, job, body, nowBy(context));
      job.version += 1;
      touch(assetBy(data, job.assetId)!);
      write({ data, context }, 'asset_maintenance', jobNamed(job), 'status_changed', {
        changes: [{ field: 'status', before: null, after: plain('completed') }],
        why: body.result,
      });
    },
    view: jobSeen,
  }),
  change<FinanceReasonCommand, AssetMaintenanceRow>({
    path: '/assets/maintenance/:jobId/cancellation',
    permission: null,
    allowed: allowedTo('assets.maintain'),
    shape: { ...command, reason },
    find: findJob,
    refusal: ({ row: job }) => (isOpen(job) ? null : no('status', 'state')),
    versionOf: (job) => job.version,
    run: ({ data, context, body, row: job }) => {
      callOff(data, job, body.reason, nowBy(context));
      job.version += 1;
      touch(assetBy(data, job.assetId)!);
      write({ data, context }, 'asset_maintenance', jobNamed(job), 'status_changed', {
        changes: [{ field: 'status', before: null, after: plain('cancelled') }],
        why: body.reason,
      });
    },
    view: jobSeen,
  }),
];

/* -------------------------------------------------------------- Verification */

export const verificationStatuses = ['open', 'review', 'closed', 'cancelled'];
const mostInOneCheck = 500;

export const verificationsFor = (
  data: Dataset,
  { session }: Context,
  params: URLSearchParams,
  permission: Permission = 'assets.view',
) =>
  data.assets.verifications
    .filter(
      (row) =>
        reachesCampus(session, 'assets.view', row.campusId) &&
        reachesCampus(session, permission, row.campusId) &&
        (!params.get('status') || row.status === params.get('status')),
    )
    .reverse();
const findCheck =
  (permission: Permission) =>
  (data: Dataset, context: Context, { verificationId }: Record<string, string>) =>
    verificationsFor(data, context, new URLSearchParams(), permission).find(
      (row) => row.id === verificationId,
    );
/** An asset can have moved to another campus since. Then only who sees it there sees its line. */
const linesSeen = (data: Dataset, { session }: Context, row: AssetVerificationRow) =>
  row.lines.filter((line) => assetFor(data, session, line.assetId));

interface LineWork {
  check: AssetVerificationRow;
  line: AssetVerificationLineRow;
}
const lineOf = (check: AssetVerificationRow, assetId: string): LineWork | undefined => {
  const line = check.lines.find((item) => item.assetId === assetId);
  return line && { check, line };
};
const staleLine = (line: AssetVerificationLineRow, version: number) =>
  line.version === version ? null : stale();
const checkNamed = (row: AssetVerificationRow) => ({ id: row.id, name: row.number });

const verifications = [
  reading('/assets/verifications', null, (context, request) => {
    const denied = allowedTo()(context) ?? filtersOf(request, { status: verificationStatuses }, []);
    if (denied) return denied;
    const data = context.read();
    const rows = context.empty ? [] : verificationsFor(data, context, queryOf(request));
    return paginate(
      rows.map((row) => verificationView(data, row)),
      request,
    );
  }),
  reading('/assets/verifications/:verificationId', null, (context, _, params) => {
    const denied = allowedTo()(context);
    if (denied) return denied;
    const data = context.read();
    const row = findCheck('assets.view')(data, context, params);
    return row ? verificationView(data, row) : missing();
  }),
  reading('/assets/verifications/:verificationId/lines', null, (context, request, params) => {
    const shows = ['waiting', 'found', 'missing', 'damaged', 'unresolved'];
    const denied = allowedTo()(context) ?? filtersOf(request, { show: shows }, []);
    if (denied) return denied;
    const data = context.read();
    const row = findCheck('assets.view')(data, context, params);
    if (!row) return missing();
    const query = queryOf(request);
    const show = query.get('show');
    const lines = linesSeen(data, context, row).filter((line) => {
      const { tag, name } = assetBy(data, line.assetId)!;
      if (show === 'waiting' && line.finding !== null) return false;
      if (show === 'unresolved' && !isUnresolved(line)) return false;
      if (show && !['waiting', 'unresolved'].includes(show) && line.finding !== show) return false;
      return matches(query.get('q'), tag, name.en, name.bn);
    });
    return paginate(
      lines.map((line) => verificationLineView(data, line)),
      request,
    );
  }),
  creation<AssetVerificationInput, AssetVerificationRow>({
    path: '/assets/verifications',
    permission: null,
    allowed: allowedTo('assets.verify'),
    shape: {
      title: shape.words(120, { required: true }),
      campusId: shape.id,
      roomId: shape.nullable(shape.id),
      department: shape.nullable(department),
      categoryId: shape.nullable(shape.id),
      submissionKey: shape.submissionKey,
    },
    find: (data, context, id) => findCheck('assets.verify')(data, context, { verificationId: id }),
    create: ({ data, context, body }) => {
      const { campusId, roomId, categoryId } = body;
      const fields = {
        ...placeProblems(data, context, 'assets.verify', { campusId, roomId, place: '' }),
        ...(categoryId === null ? {} : categoryProblems(data, categoryId)),
      };
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const rows = data.assets.records.filter(
        (row) =>
          row.disposedAt === null &&
          !row.missing &&
          row.campusId === campusId &&
          (roomId === null || row.roomId === roomId) &&
          (body.department === null || row.department === body.department) &&
          (categoryId === null || row.categoryId === categoryId),
      );
      if (rows.length === 0) return fieldsProblem({ campusId: 'nothing_to_check' });
      if (rows.length > mostInOneCheck) return fieldsProblem({ campusId: 'too_many' });
      const busy = new Set(
        data.assets.verifications
          .filter((row) => row.status === 'open' || row.status === 'review')
          .flatMap((row) => row.lines.filter((line) => !line.finding || isUnresolved(line)))
          .map((line) => line.assetId),
      );
      if (rows.some((row) => busy.has(row.id))) return refused(no('campusId', 'being_verified'));
      const by = nowBy(context);
      const check: AssetVerificationRow = {
        ...nextDocument(data, 'AVR', by.at),
        version: 1,
        title: body.title.trim(),
        status: 'open',
        campusId,
        roomId,
        department: body.department,
        categoryId,
        startedAt: by.at,
        startedById: by.byId,
        finishedAt: null,
        closedAt: null,
        cancelReason: '',
        lines: rows.map((row) => lineFor(data, row)),
      };
      data.assets.verifications.push(check);
      write({ data, context }, 'asset_verification', checkNamed(check), 'created', {
        why: check.title,
      });
      return check;
    },
    view: ({ data, row }) => verificationView(data, row),
  }),

  // Several people count at once, so each line has its own version and nobody blocks another.
  change<AssetFindingInput, AssetVerificationRow>({
    path: '/assets/verifications/:verificationId/findings',
    permission: null,
    allowed: allowedTo('assets.verify'),
    shape: {
      ...command,
      assetId: shape.id,
      finding: shape.oneOf(['found', 'missing', 'damaged']),
      note,
    },
    find: findCheck('assets.verify'),
    refusal: ({ data, context, body, row }) => {
      const found = lineOf(row, body.assetId);
      if (!found || !assetFor(data, context.session, body.assetId, 'assets.verify')) {
        return missing();
      }
      if (row.status !== 'open') return no('status', 'not_open');
      return body.finding === 'damaged' && !body.note.trim()
        ? fieldsProblem({ note: 'required' })
        : staleLine(found.line, body.version);
    },
    run: ({ context, body, row }) => {
      const { line } = lineOf(row, body.assetId)!;
      const { at, byId } = nowBy(context);
      Object.assign(line, {
        version: line.version + 1,
        finding: body.finding,
        note: body.note.trim(),
        checkedAt: at,
        checkedById: byId,
      });
      row.version += 1;
    },
    view: ({ data, row }) => verificationView(data, row),
  }),

  change<FinanceCommand, AssetVerificationRow>({
    path: '/assets/verifications/:verificationId/finish',
    permission: null,
    allowed: allowedTo('assets.verify'),
    shape: command,
    find: findCheck('assets.verify'),
    refusal: ({ row }) => {
      if (row.status !== 'open') return no('status', 'not_open');
      return row.lines.some((line) => line.finding === null) ? no('status', 'unfinished') : null;
    },
    versionOf: (row) => row.version,
    run: ({ data, context, row }) => {
      const by = nowBy(context);
      for (const line of row.lines) {
        const asset = assetBy(data, line.assetId)!;
        if (asset.disposedAt !== null || line.finding === 'missing') continue;
        seenAgain(data, asset, `${row.number}: ${row.title}`, by);
      }
      row.finishedAt = by.at;
      const open = row.lines.filter(isUnresolved).length;
      row.status = open > 0 ? 'review' : 'closed';
      if (open === 0) row.closedAt = by.at;
      row.version += 1;
      write({ data, context }, 'asset_verification', checkNamed(row), 'submitted', {
        changes: [{ field: 'status', before: null, after: plain(row.status) }],
      });
      if (open === 0) return;
      tell(
        data,
        {
          en: `${row.number}: differences to review (${open})`,
          bn: `${row.number}: পর্যালোচনার অপেক্ষায় গরমিল (${open.toLocaleString('bn-BD')})`,
        },
        { permission: 'assets.manage', campusId: row.campusId },
        'asset_verifications',
      );
    },
    view: ({ data, row }) => verificationView(data, row),
  }),

  change<AssetResolutionInput, AssetVerificationRow>({
    path: '/assets/verifications/:verificationId/resolutions',
    permission: null,
    allowed: allowedTo('assets.verify', 'assets.manage'),
    shape: {
      ...command,
      assetId: shape.id,
      resolution: shape.oneOf(['confirm_missing', 'located', 'confirm_damaged', 'no_damage']),
      note: reason,
    },
    find: (data, context, params) =>
      findCheck('assets.verify')(data, context, params) &&
      findCheck('assets.manage')(data, context, params),
    refusal: ({ data, context, body, row }) => {
      const found = lineOf(row, body.assetId);
      if (!found || !assetFor(data, context.session, body.assetId, 'assets.manage')) {
        return missing();
      }
      if (row.status !== 'review') return no('status', 'not_in_review');
      if (!isUnresolved(found.line)) return no('status', 'state');
      const fits =
        found.line.finding === 'missing'
          ? ['confirm_missing', 'located']
          : ['confirm_damaged', 'no_damage'];
      if (!fits.includes(body.resolution)) return fieldsProblem({ resolution: 'wrong_resolution' });
      return staleLine(found.line, body.version);
    },
    run: ({ data, context, body, row }) => {
      const { line } = lineOf(row, body.assetId)!;
      const asset = assetBy(data, body.assetId)!;
      const by = nowBy(context);
      const words = `${row.number}: ${body.note.trim()}`;
      const event = { happenedOn: today(), description: words };
      if (asset.disposedAt === null && !asset.missing) {
        if (body.resolution === 'confirm_missing') {
          incident(data, asset, { kind: 'loss', ...event }, by);
        } else if (body.resolution === 'confirm_damaged') {
          incident(data, asset, { kind: 'damage', ...event }, by);
        } else if (body.resolution === 'located') seenAgain(data, asset, words, by);
        touch(asset);
      }
      Object.assign(line, {
        version: line.version + 1,
        resolution: body.resolution,
        resolutionNote: body.note.trim(),
        resolvedAt: by.at,
        resolvedById: by.byId,
      });
      if (!row.lines.some(isUnresolved)) {
        row.status = 'closed';
        row.closedAt = by.at;
      }
      row.version += 1;
      write({ data, context }, 'asset_verification', checkNamed(row), 'decided', {
        changes: [{ field: asset.tag, before: null, after: plain(body.resolution) }],
        why: body.note,
      });
    },
    view: ({ data, row }) => verificationView(data, row),
  }),

  change<FinanceReasonCommand, AssetVerificationRow>({
    path: '/assets/verifications/:verificationId/cancellation',
    permission: null,
    allowed: allowedTo('assets.verify'),
    shape: { ...command, reason },
    find: findCheck('assets.verify'),
    refusal: ({ row }) => (row.status === 'open' ? null : no('status', 'not_open')),
    versionOf: (row) => row.version,
    run: ({ data, context, body, row }) => {
      row.status = 'cancelled';
      row.closedAt = clock.now;
      row.cancelReason = body.reason.trim();
      row.version += 1;
      write({ data, context }, 'asset_verification', checkNamed(row), 'status_changed', {
        changes: [{ field: 'status', before: null, after: plain('cancelled') }],
        why: body.reason,
      });
    },
    view: ({ data, row }) => verificationView(data, row),
  }),
];

function seenAgain(data: Dataset, asset: AssetRow, words: string, by: ReturnType<typeof nowBy>) {
  asset.lastVerifiedOn = by.at.slice(0, 10);
  touch(asset);
  happened(data, asset, 'verified', by, { note: words });
}

/* ------------------------------------------------------------------ Disposal */

export const disposalStatuses = ['requested', 'approved', 'rejected', 'cancelled', 'completed'];

export const disposalsFor = (data: Dataset, { session }: Context, params: URLSearchParams) =>
  data.assets.disposals
    .filter((row) => {
      const asset = assetFor(data, session, row.assetId);
      if (!asset || (params.get('status') && row.status !== params.get('status'))) return false;
      return matches(params.get('q'), row.number, asset.tag, asset.name.en, asset.name.bn);
    })
    .reverse();
const findDisposal =
  (permission: Permission) =>
  (data: Dataset, { session }: Context, { disposalId }: Record<string, string>) => {
    const row = data.assets.disposals.find((item) => item.id === disposalId);
    return row && assetFor(data, session, row.assetId, permission) ? row : undefined;
  };
const disposalNamed = (row: AssetDisposalRow) => ({ id: row.id, name: row.number });
const disposalSeen = ({
  data,
  context,
  row,
}: {
  data: Dataset;
  context: Context;
  row: AssetDisposalRow;
}) => disposalView(data, row, context.session);
const outcome: Record<'approved' | 'rejected', LocalizedText> = {
  approved: { en: 'approved', bn: 'অনুমোদিত' },
  rejected: { en: 'refused', bn: 'প্রত্যাখ্যাত' },
};

/** Custody, work or a loss that came up after the request was written stops it again. */
function notReady(data: Dataset, row: AssetDisposalRow) {
  const asset = assetBy(data, row.assetId)!;
  const facts = factsOf(data, asset);
  if (facts.disposed) return no('status', 'disposed');
  if (facts.held) return no('status', 'still_assigned');
  if (facts.inWork) return no('status', 'in_maintenance');
  return facts.missing && row.method !== 'write_off' ? no('method', 'write_off_only') : null;
}

const disposals = [
  reading('/assets/disposals', null, (context, request) => {
    const denied = allowedTo()(context) ?? filtersOf(request, { status: disposalStatuses }, []);
    if (denied) return denied;
    const data = context.read();
    const rows = context.empty ? [] : disposalsFor(data, context, queryOf(request));
    return paginate(
      rows.map((row) => disposalView(data, row, context.session)),
      request,
    );
  }),
  reading('/assets/disposals/:disposalId', null, (context, _, params) => {
    const denied = allowedTo()(context);
    if (denied) return denied;
    const data = context.read();
    const row = findDisposal('assets.view')(data, context, params);
    return row ? disposalView(data, row, context.session) : missing();
  }),
  creation<AssetDisposalInput, AssetDisposalRow>({
    path: '/assets/disposals',
    permission: null,
    allowed: allowedTo('assets.request_disposal'),
    shape: {
      assetId: shape.id,
      method: shape.oneOf(['sale', 'scrap', 'donation', 'write_off']),
      reason,
      support: note,
      submissionKey: shape.submissionKey,
    },
    find: (data, context, id) =>
      findDisposal('assets.request_disposal')(data, context, { disposalId: id }),
    create: ({ data, context, body }) => {
      const asset = assetFor(data, context.session, body.assetId, 'assets.request_disposal');
      if (!asset) return fieldsProblem({ assetId: 'unknown' });
      const blocked = refuse(data, asset, 'request_disposal');
      if (blocked) return refused(blocked);
      // What is not there can be written off, but not sold, scrapped or given away.
      if (asset.missing && body.method !== 'write_off') {
        return fieldsProblem({ method: 'write_off_only' });
      }
      const by = nowBy(context);
      const row: AssetDisposalRow = {
        ...nextDocument(data, 'ADS', by.at),
        version: 1,
        assetId: asset.id,
        method: body.method,
        status: 'requested',
        reason: body.reason.trim(),
        support: body.support.trim(),
        requestedAt: by.at,
        requestedById: by.byId,
        decidedAt: null,
        decidedById: null,
        decisionNote: '',
        closedAt: null,
        closedById: null,
        closingNote: '',
      };
      data.assets.disposals.push(row);
      touch(asset);
      happened(data, asset, 'disposal_requested', by, { note: `${row.number}: ${row.reason}` });
      write({ data, context }, 'asset_disposal', disposalNamed(row), 'submitted', {
        why: `${asset.tag}: ${row.reason}`,
      });
      tell(
        data,
        {
          en: `Disposal to decide: ${asset.name.en} (${asset.tag})`,
          bn: `বাতিলের সিদ্ধান্ত প্রয়োজন: ${asset.name.bn} (${asset.tag})`,
        },
        { permission: 'assets.approve_disposal', campusId: asset.campusId },
        'asset_disposals',
      );
      return row;
    },
    view: disposalSeen,
  }),
  change<FinanceDecision, AssetDisposalRow>({
    path: '/assets/disposals/:disposalId/decision',
    permission: null,
    allowed: allowedTo('assets.approve_disposal'),
    shape: decisionShape,
    find: findDisposal('assets.approve_disposal'),
    refusal: ({ data, context, body, row }) => {
      if (row.status !== 'requested') return no('status', 'state');
      if (row.requestedById === context.session.user.id) return no('decision', 'self');
      if (body.decision === 'rejected') {
        return body.note.trim() ? null : fieldsProblem({ note: 'required' });
      }
      return notReady(data, row);
    },
    versionOf: (row) => row.version,
    run: ({ data, context, body, row }) => {
      const by = nowBy(context);
      const asset = assetBy(data, row.assetId)!;
      row.status = body.decision;
      row.decidedAt = by.at;
      row.decidedById = by.byId;
      row.decisionNote = body.note.trim();
      row.version += 1;
      touch(asset);
      const kind = body.decision === 'approved' ? 'disposal_approved' : 'disposal_rejected';
      happened(data, asset, kind, by, { note: `${row.number}: ${row.decisionNote}` });
      write({ data, context }, 'asset_disposal', disposalNamed(row), 'decided', {
        changes: [{ field: 'status', before: null, after: plain(body.decision) }],
        why: body.note,
      });
      const { en, bn } = outcome[body.decision];
      tell(
        data,
        { en: `${row.number} was ${en}`, bn: `${row.number} ${bn}` },
        { userId: row.requestedById },
        'asset_disposals',
      );
    },
    view: disposalSeen,
  }),
  change<FinanceReasonCommand, AssetDisposalRow>({
    path: '/assets/disposals/:disposalId/completion',
    permission: null,
    allowed: allowedTo('assets.request_disposal'),
    shape: { ...command, reason },
    find: findDisposal('assets.request_disposal'),
    refusal: ({ data, row }) =>
      row.status === 'approved' ? notReady(data, row) : no('status', 'not_approved'),
    versionOf: (row) => row.version,
    run: ({ data, context, body, row }) => {
      const by = nowBy(context);
      closeRequest(row, 'completed', body.reason, by);
      dispose(data, assetBy(data, row.assetId)!, `${row.number}: ${row.closingNote}`, by);
      write({ data, context }, 'asset_disposal', disposalNamed(row), 'status_changed', {
        changes: [{ field: 'status', before: null, after: plain('completed') }],
        why: body.reason,
      });
    },
    view: disposalSeen,
  }),
  change<FinanceReasonCommand, AssetDisposalRow>({
    path: '/assets/disposals/:disposalId/cancellation',
    permission: null,
    allowed: allowedTo('assets.request_disposal'),
    shape: { ...command, reason },
    find: findDisposal('assets.request_disposal'),
    refusal: ({ data, row }) =>
      isLeaving(data, row.assetId) && (row.status === 'requested' || row.status === 'approved')
        ? null
        : no('status', 'state'),
    versionOf: (row) => row.version,
    run: ({ data, context, body, row }) => {
      const by = nowBy(context);
      closeRequest(row, 'cancelled', body.reason, by);
      const asset = assetBy(data, row.assetId)!;
      touch(asset);
      happened(data, asset, 'disposal_cancelled', by, {
        note: `${row.number}: ${row.closingNote}`,
      });
      write({ data, context }, 'asset_disposal', disposalNamed(row), 'status_changed', {
        changes: [{ field: 'status', before: null, after: plain('cancelled') }],
        why: body.reason,
      });
    },
    view: disposalSeen,
  }),
];

function closeRequest(
  row: AssetDisposalRow,
  status: 'completed' | 'cancelled',
  words: string,
  { at, byId }: ReturnType<typeof nowBy>,
) {
  Object.assign(row, { status, closedAt: at, closedById: byId, closingNote: words.trim() });
  row.version += 1;
}

export const assetProcessHandlers = [...maintenance, ...verifications, ...disposals];
