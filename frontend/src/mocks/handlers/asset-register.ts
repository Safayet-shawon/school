import type {
  AssetAssignInput,
  AssetCategoryChange,
  AssetCategoryInput,
  AssetChangeInput,
  AssetCostInput,
  AssetCustodyTarget,
  AssetDocumentInput,
  AssetIncidentInput,
  AssetManualInput,
  AssetRecoveryInput,
  AssetRegistration,
  AssetReturnInput,
  AssetSettingsInput,
  AssetSourceInput,
  AssetTransferInput,
  FinanceCommand,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { reachesCampus } from '@/platform/assets/access';
import { tagOf } from '@/platform/assets/rules';
import { unitCost } from '@/platform/assets/value';
import { clock, today } from '../clock';
import type { AssetCategoryRow, AssetRow } from '../data/asset-types';
import {
  assetBy,
  custodianName,
  custodyOf,
  freshTag,
  giveTo,
  happened,
  incident,
  placeIn,
  placeName,
  refuse,
  register,
  settleIncidents,
  takeFrom,
} from '../data/asset-work';
import {
  assetFor,
  assetsFor,
  categoryView,
  custodianList,
  detailView,
  eventsOf,
  eventView,
  overviewOf,
  ownView,
  refOf,
  setupView,
  sourcesOf,
  visibleAssets,
} from '../data/asset-views';
import { changesBetween } from '../data/audit';
import { assetViews } from '../data/inventory-views';
import { ownStaff } from '../data/staff';
import { no } from '../data/stock-work';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, nextId, paginate, problem, queryOf, type Context } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import {
  allowedEverywhere,
  allowedTo,
  categoryProblems,
  command,
  condition,
  conditions,
  cost,
  custodian,
  custodianProblems,
  department,
  findAsset,
  maybeDay,
  note,
  place,
  placeProblems,
  reason,
  serialTaken,
  tagProblem,
  tell,
  write,
  writeAsset,
} from './asset-commands';
import { refused } from './exam-commands';
import { change, creation, doing, reading } from './finance-commands';
import { departments, matches } from './inventory-commands';

const statuses = ['in_use', 'available', 'maintenance', 'damaged', 'missing', 'disposed'];
const methods = ['procurement', 'earlier_purchase', 'donation', 'government', 'other'];
export const eventKinds = [
  'registered',
  'edited',
  'cost_corrected',
  'document_added',
  'assigned',
  'acknowledged',
  'returned',
  'transferred',
  'maintenance_planned',
  'fault_reported',
  'maintenance_started',
  'maintenance_completed',
  'maintenance_cancelled',
  'verified',
  'damaged',
  'missing',
  'recovered',
  'disposal_requested',
  'disposal_approved',
  'disposal_rejected',
  'disposal_cancelled',
  'disposed',
];
export const registerChoices = {
  status: statuses,
  custody: ['assigned', 'unassigned'],
  department: departments,
  condition: conditions,
  method: methods,
  verification: ['due'],
  sort: ['tag', 'name', 'newest', 'value'],
};

const trimmed = ({ en, bn }: { en: string; bn: string }) => ({ en: en.trim(), bn: bn.trim() });
const any = (fields: Fields) => Object.keys(fields).length > 0;
const wrong = (...parts: Fields[]) => {
  const fields: Fields = Object.assign({}, ...parts);
  return any(fields) ? fieldsProblem(fields) : null;
};
const nowBy = (context: Context) => doing(context, clock.now);
const toMember = (target: AssetCustodyTarget) => ({ ...target, memberId: target.custodianId });

/** Somebody who may not see what assets cost can neither set an amount nor guess at one. */
const hiddenCost = ({ session }: Context, campusId: string, costMinor: number | null): Fields =>
  costMinor === null || reachesCampus(session, 'assets.costs', campusId)
    ? {}
    : { costMinor: 'cost_hidden' };

/* ------------------------------------------------------------------ Reading */

const reads = [
  reading('/assets/overview', null, (context) => {
    const data = context.read();
    return allowedTo()(context) ?? overviewOf(data, context.session);
  }),
  reading(
    '/assets/setup',
    null,
    (context) => allowedTo()(context) ?? setupView(context.read(), context.session),
  ),
  reading('/assets/custodians', null, (context, request) => {
    const denied = allowedTo('assets.assign')(context) ?? filtersOf(request, {}, []);
    if (denied) return denied;
    const q = queryOf(request).get('q');
    return paginate(context.empty ? [] : custodianList(context.read(), q), request);
  }),
  reading('/assets/sources', null, (context, request) => {
    const denied =
      allowedEverywhere('assets.manage')(context) ??
      filtersOf(request, { state: ['open', 'done'] }, []);
    if (denied) return denied;
    const params = queryOf(request);
    const rows = sourcesOf(context.read(), context.session).filter(
      (row) =>
        (!params.get('state') || (params.get('state') === 'open') === row.remaining > 0) &&
        matches(
          params.get('q'),
          row.item.sku,
          row.item.name.en,
          row.item.name.bn,
          row.issue.number,
          row.purchase?.number,
          row.recipient,
        ),
    );
    return paginate(context.empty ? [] : rows, request);
  }),
  reading('/assets/records', null, (context, request) => {
    const denied = allowedTo()(context) ?? filtersOf(request, registerChoices, []);
    if (denied) return denied;
    const params = queryOf(request);
    if (params.get('sort') === 'value') {
      const costly = allowedTo('assets.costs')(context);
      if (costly) return costly;
    }
    const rows = context.empty ? [] : assetsFor(context.read(), context.session, params);
    return paginate(rows, request);
  }),
  reading('/assets/records/:assetId', null, (context, _, { assetId }) => {
    const denied = allowedTo()(context);
    if (denied) return denied;
    const data = context.read();
    const row = assetFor(data, context.session, assetId);
    return row ? detailView(data, row, context.session) : missing();
  }),
  reading('/assets/events', null, (context, request) => {
    const denied = allowedTo()(context) ?? filtersOf(request, { kind: eventKinds }, ['from', 'to']);
    if (denied) return denied;
    const data = context.read();
    return paginate(
      context.empty
        ? []
        : eventsFor(data, context, queryOf(request)).map((row) => eventView(data, row)),
      request,
    );
  }),
];

export function eventsFor(data: Dataset, { session }: Context, params: URLSearchParams) {
  const [kind, from, to] = ['kind', 'from', 'to'].map((key) => params.get(key));
  return eventsOf(data, new Set(visibleAssets(data, session).map(({ id }) => id))).filter((row) => {
    const on = row.at.slice(0, 10);
    const { tag, name } = assetBy(data, row.assetId)!;
    return (
      (!kind || row.kind === kind) &&
      (!from || on >= from) &&
      (!to || on <= to) &&
      matches(params.get('q'), tag, name.en, name.bn)
    );
  });
}

/* ------------------------------------------------------ Categories, settings */

const life = {
  name: shape.bothNames,
  usefulLifeMonths: shape.nullable(shape.whole(1, 600)),
  residualPercent: shape.whole(0, 100),
  submissionKey: shape.submissionKey,
};
const nameTaken = (data: Dataset, name: { en: string; bn: string }, own?: string) =>
  data.assets.categories.some(
    (row) =>
      row.id !== own &&
      (row.name.en.toLowerCase() === name.en.trim().toLowerCase() ||
        row.name.bn === name.bn.trim()),
  );

const lists = [
  change<AssetSettingsInput, Dataset['assets']['settings']>({
    method: 'put',
    path: '/assets/settings',
    permission: null,
    allowed: allowedEverywhere('assets.manage'),
    shape: {
      ...command,
      tagPrefix: shape.words(10, { required: true }),
      verifyEveryMonths: shape.whole(1, 60),
    },
    find: (data) => data.assets.settings,
    refusal: ({ body }) =>
      /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(tagOf(body.tagPrefix))
        ? null
        : fieldsProblem({ tagPrefix: 'tag_format' }),
    versionOf: (row) => row.version,
    run: ({ data, context, body, row }) => {
      const after = { tagPrefix: tagOf(body.tagPrefix), verifyEveryMonths: body.verifyEveryMonths };
      const changes = changesBetween(data, row, after);
      Object.assign(row, after, { version: row.version + 1 });
      write(
        { data, context },
        'asset_settings',
        { id: 'settings', name: row.tagPrefix },
        'updated',
        {
          changes,
        },
      );
    },
    view: ({ data, context }) => setupView(data, context.session),
  }),
  creation<AssetCategoryInput, AssetCategoryRow>({
    path: '/assets/categories',
    permission: null,
    allowed: allowedEverywhere('assets.manage'),
    shape: life,
    find: (data, _, id) => data.assets.categories.find((row) => row.id === id),
    create: ({ data, context, body }) => {
      if (nameTaken(data, body.name)) return fieldsProblem({ name: 'duplicate' });
      const row: AssetCategoryRow = {
        id: nextId(data, 'acg'),
        version: 1,
        name: trimmed(body.name),
        usefulLifeMonths: body.usefulLifeMonths,
        residualPercent: body.residualPercent,
        status: 'active',
      };
      data.assets.categories.push(row);
      write({ data, context }, 'asset_category', { id: row.id, name: row.name.en }, 'created');
      return row;
    },
    view: ({ data, context, row }) => categoryView(data, row, context.session),
  }),
  change<AssetCategoryChange, AssetCategoryRow>({
    method: 'put',
    path: '/assets/categories/:categoryId',
    permission: null,
    allowed: allowedEverywhere('assets.manage'),
    shape: { ...life, version: shape.version, status: shape.oneOf(['active', 'archived']) },
    find: (data, _, { categoryId }) => data.assets.categories.find((row) => row.id === categoryId),
    refusal: ({ data, body, row }) => {
      if (nameTaken(data, body.name, row.id)) return fieldsProblem({ name: 'duplicate' });
      const used = data.assets.records.some(
        (item) => item.categoryId === row.id && item.disposedAt === null,
      );
      return body.status === 'archived' && used ? no('status', 'in_use') : null;
    },
    versionOf: (row) => row.version,
    run: ({ data, context, body, row }) => {
      const { usefulLifeMonths, residualPercent, status } = body;
      const after = { name: trimmed(body.name), usefulLifeMonths, residualPercent, status };
      const changes = changesBetween(data, row, after);
      Object.assign(row, after, { version: row.version + 1 });
      write({ data, context }, 'asset_category', { id: row.id, name: row.name.en }, 'updated', {
        changes,
      });
    },
    view: ({ data, context, row }) => categoryView(data, row, context.session),
  }),
];

/* -------------------------------------------------------------- Registration */

const makers = { manufacturer: shape.words(120), model: shape.words(120) };
const batchOf = (data: Dataset, { session }: Context, id: string) => {
  const rows = data.assets.records.filter((row) => row.origin.batchId === id);
  const seen = rows.every((row) => assetFor(data, session, row.id, 'assets.manage'));
  return rows.length > 0 && seen ? { id, rows } : undefined;
};

const registrations = [
  /**
   * Reads the line of the issue and writes only into the register. The store already took the goods
   * out of the stock and the books already hold their cost, so neither is touched again.
   */
  creation<AssetSourceInput, { id: string; rows: AssetRow[] }>({
    path: '/assets/registrations',
    permission: null,
    allowed: allowedEverywhere('assets.manage'),
    shape: {
      sourceId: shape.id,
      name: shape.bothNames,
      categoryId: shape.id,
      ...makers,
      condition,
      department,
      ...place,
      warrantyUntil: maybeDay,
      units: shape.list(
        shape.record({
          unit: shape.whole(1, 100_000),
          serialNumber: shape.words(60),
          tag: shape.nullable(shape.words(30, { required: true })),
        }),
        { most: 50, tooMany: 'too_many' },
      ),
      submissionKey: shape.submissionKey,
    },
    find: batchOf,
    create: ({ data, context, body }) => {
      const source = assetViews(data).find((row) => row.id === body.sourceId);
      if (!source) return fieldsProblem({ sourceId: 'unknown' });
      const early = body.warrantyUntil !== null && body.warrantyUntil < source.issuedOn;
      const no422 = wrong(
        categoryProblems(data, body.categoryId),
        placeProblems(data, context, 'assets.manage', body),
        early ? { warrantyUntil: 'before_purchase' } : {},
        body.units.length === 0 ? { units: 'nothing_chosen' } : {},
      );
      if (no422) return no422;

      const taken = new Set(
        data.assets.records
          .filter((row) => row.origin.sourceId === source.id)
          .map((row) => row.origin.unit),
      );
      const fields: Fields = {};
      const conflicts: Fields = {};
      const units = new Set<number>();
      const tags: string[] = [];
      const serials = new Set<string>();
      body.units.forEach(({ unit, tag, serialNumber }, index) => {
        const at = `units.${index}`;
        if (unit > source.quantity) fields[`${at}.unit`] = 'above_issued';
        else if (units.has(unit)) fields[`${at}.unit`] = 'twice';
        else if (taken.has(unit)) conflicts[`${at}.unit`] = 'already_registered';
        units.add(unit);
        const tagWrong = tagProblem(data, tag, tags);
        if (tagWrong) fields[`${at}.tag`] = tagWrong;
        if (tag !== null) tags.push(tagOf(tag));
        const serial = serialNumber.trim().toLowerCase();
        const known = serialTaken(data, { serialNumber, manufacturer: body.manufacturer });
        if (known || (serial && serials.has(serial))) fields[`${at}.serialNumber`] = 'duplicate';
        serials.add(serial);
      });
      if (any(fields)) return fieldsProblem(fields);
      if (any(conflicts)) return refused({ fields: conflicts });

      const batchId = nextId(data, 'arg');
      const by = nowBy(context);
      const rows = body.units.map(({ unit, serialNumber, tag }) => {
        const row = register(
          data,
          {
            id: nextId(data, 'ast'),
            tag: tag === null ? freshTag(data) : tagOf(tag),
            name: trimmed(body.name),
            description: '',
            categoryId: body.categoryId,
            serialNumber: serialNumber.trim(),
            manufacturer: body.manufacturer.trim(),
            model: body.model.trim(),
            condition: body.condition,
            department: body.department,
            campusId: body.campusId,
            roomId: body.roomId,
            place: body.place.trim(),
            acquiredOn: source.issuedOn,
            method: 'procurement',
            costMinor: unitCost(source.valueMinor, source.quantity, unit),
            warrantyUntil: body.warrantyUntil,
            origin: {
              batchId,
              sourceId: source.id,
              unit,
              note: `${source.issue.number}, ${unit}/${source.quantity}`,
              ...by,
            },
          },
          by,
        );
        writeAsset({ data, context }, row, 'created', { why: row.origin.note });
        return row;
      });
      return { id: batchId, rows };
    },
    view: ({ data, row }): AssetRegistration => ({
      id: row.id,
      assets: row.rows.map(({ id }) => refOf(data, id)),
    }),
  }),

  creation<AssetManualInput, AssetRow>({
    path: '/assets/records',
    permission: null,
    allowed: allowedTo('assets.manage'),
    shape: {
      name: shape.bothNames,
      description: note,
      categoryId: shape.id,
      tag: shape.nullable(shape.words(30, { required: true })),
      serialNumber: shape.words(60),
      ...makers,
      condition,
      department,
      ...place,
      acquiredOn: shape.day,
      method: shape.oneOf(methods.slice(1)),
      costMinor: cost,
      provenance: reason,
      warrantyUntil: maybeDay,
      submissionKey: shape.submissionKey,
    },
    find: (data, { session }, id) => assetFor(data, session, id, 'assets.manage'),
    create: ({ data, context, body }) => {
      const tagWrong = tagProblem(data, body.tag);
      const problems = wrong(
        categoryProblems(data, body.categoryId),
        placeProblems(data, context, 'assets.manage', body),
        hiddenCost(context, body.campusId, body.costMinor),
        body.acquiredOn > today() ? { acquiredOn: 'future' } : {},
        body.warrantyUntil !== null && body.warrantyUntil < body.acquiredOn
          ? { warrantyUntil: 'before_purchase' }
          : {},
        tagWrong ? { tag: tagWrong } : {},
        serialTaken(data, body) ? { serialNumber: 'duplicate' } : {},
      );
      if (problems) return problems;
      const by = nowBy(context);
      const id = nextId(data, 'ast');
      const row = register(
        data,
        {
          id,
          tag: body.tag === null ? freshTag(data) : tagOf(body.tag),
          name: trimmed(body.name),
          description: body.description.trim(),
          categoryId: body.categoryId,
          serialNumber: body.serialNumber.trim(),
          manufacturer: body.manufacturer.trim(),
          model: body.model.trim(),
          condition: body.condition,
          department: body.department,
          campusId: body.campusId,
          roomId: body.roomId,
          place: body.place.trim(),
          acquiredOn: body.acquiredOn,
          method: body.method,
          costMinor: body.costMinor,
          warrantyUntil: body.warrantyUntil,
          origin: { batchId: id, sourceId: null, unit: null, note: body.provenance.trim(), ...by },
        },
        by,
      );
      writeAsset({ data, context }, row, 'created', { why: row.origin.note });
      return row;
    },
    view: ({ data, context, row }) => detailView(data, row, context.session),
  }),
];

/* ------------------------------------------------------- Changes of one asset */

const seen = ({ data, context, row }: { data: Dataset; context: Context; row: AssetRow }) =>
  detailView(data, row, context.session);
const versionOf = (row: AssetRow) => row.version;

const changes = [
  change<AssetChangeInput, AssetRow>({
    method: 'put',
    path: '/assets/records/:assetId',
    permission: null,
    allowed: allowedTo('assets.manage'),
    shape: {
      ...command,
      name: shape.bothNames,
      description: note,
      categoryId: shape.id,
      serialNumber: shape.words(60),
      ...makers,
      department,
      warrantyUntil: maybeDay,
      reason,
    },
    find: findAsset('assets.manage'),
    refusal: ({ data, body, row }) =>
      refuse(data, row, 'edit') ??
      wrong(
        categoryProblems(data, body.categoryId, row.categoryId),
        serialTaken(data, body, row.id) ? { serialNumber: 'duplicate' } : {},
        body.warrantyUntil !== null && body.warrantyUntil < row.acquiredOn
          ? { warrantyUntil: 'before_purchase' }
          : {},
      ),
    versionOf,
    run: ({ data, context, body, row }) => {
      const after = {
        name: trimmed(body.name),
        description: body.description.trim(),
        categoryId: body.categoryId,
        serialNumber: body.serialNumber.trim(),
        manufacturer: body.manufacturer.trim(),
        model: body.model.trim(),
        department: body.department,
        warrantyUntil: body.warrantyUntil,
      };
      const named = (id: string) => data.assets.categories.find((item) => item.id === id)!.name;
      const differences = changesBetween(
        data,
        { ...row, categoryId: named(row.categoryId) },
        { ...after, categoryId: named(after.categoryId) },
      );
      Object.assign(row, after, { version: row.version + 1 });
      happened(data, row, 'edited', nowBy(context), { note: body.reason });
      writeAsset({ data, context }, row, 'updated', { changes: differences, why: body.reason });
    },
    view: seen,
  }),

  change<AssetCostInput, AssetRow>({
    path: '/assets/records/:assetId/cost',
    permission: null,
    allowed: allowedTo('assets.manage', 'assets.costs'),
    shape: { ...command, costMinor: cost, reason },
    find: (data, context, params) => {
      const row = findAsset('assets.manage')(data, context, params);
      return row && reachesCampus(context.session, 'assets.costs', row.campusId) ? row : undefined;
    },
    refusal: ({ data, body, row }) => {
      // The store knows what it handed out. Another amount here would contradict the books.
      if (row.method === 'procurement') return no('costMinor', 'from_store');
      const blocked = refuse(data, row, 'correct_cost');
      if (blocked) return blocked;
      return body.costMinor === row.costMinor ? no('costMinor', 'nothing_changed') : null;
    },
    versionOf,
    run: ({ data, context, body, row }) => {
      row.costMinor = body.costMinor;
      row.version += 1;
      happened(data, row, 'cost_corrected', nowBy(context), { note: body.reason });
      writeAsset({ data, context }, row, 'updated', {
        changes: [{ field: 'costMinor', before: null, after: null }],
        why: body.reason,
      });
    },
    view: seen,
  }),

  change<AssetDocumentInput, AssetRow>({
    path: '/assets/records/:assetId/documents',
    permission: null,
    allowed: allowedTo('assets.manage'),
    shape: {
      ...command,
      title: shape.words(120, { required: true }),
      kind: shape.oneOf(['invoice', 'warranty', 'manual', 'photo', 'other']),
      reference: shape.words(200, { required: true }),
    },
    find: findAsset('assets.manage'),
    refusal: ({ data, row }) =>
      refuse(data, row, 'add_document') ??
      (row.documents.length >= 50 ? no('title', 'too_many') : null),
    versionOf,
    run: ({ data, context, body, row }) => {
      const { at, byId } = nowBy(context);
      const title = body.title.trim();
      row.documents.push({
        id: `ado_${row.id}_${row.documents.length + 1}`,
        title,
        kind: body.kind,
        reference: body.reference.trim(),
        addedAt: at,
        addedById: byId,
      });
      row.version += 1;
      happened(data, row, 'document_added', { at, byId }, { note: title });
      writeAsset({ data, context }, row, 'updated', { why: title });
    },
    view: seen,
  }),

  change<AssetAssignInput, AssetRow>({
    path: '/assets/records/:assetId/assignment',
    permission: null,
    allowed: allowedTo('assets.assign'),
    shape: { ...command, custodian, purpose: note, expectedReturnOn: maybeDay },
    find: findAsset('assets.assign'),
    refusal: ({ data, body, row }) =>
      refuse(data, row, 'assign') ??
      wrong(
        custodianProblems(data, body.custodian),
        body.expectedReturnOn !== null && body.expectedReturnOn < today()
          ? { expectedReturnOn: 'past' }
          : {},
      ),
    versionOf,
    run: ({ data, context, body, row }) => {
      const by = nowBy(context);
      const custody = giveTo(row, { ...toMember(body.custodian), ...body }, by);
      row.version += 1;
      const to = custodianName(data, custody);
      happened(data, row, 'assigned', by, { note: body.purpose, to });
      writeAsset({ data, context }, row, 'updated', {
        changes: [{ field: 'custodian', before: null, after: to }],
        why: body.purpose,
      });
      tellCustodian(data, row, custody.memberId);
    },
    view: seen,
  }),

  change<AssetReturnInput, AssetRow>({
    path: '/assets/records/:assetId/return',
    permission: null,
    allowed: allowedTo('assets.assign'),
    shape: { ...command, condition, ...place, note },
    find: findAsset('assets.assign'),
    refusal: ({ data, context, body, row }) =>
      refuse(data, row, 'return') ??
      wrong(placeProblems(data, context, 'assets.assign', body, row)),
    versionOf,
    run: ({ data, context, body, row }) => {
      const by = nowBy(context);
      const worse = body.condition === 'damaged' && row.condition !== 'damaged';
      row.condition = body.condition;
      const custody = takeFrom(row, body.note, by)!;
      placeIn(row, body);
      row.version += 1;
      const from = custodianName(data, custody);
      happened(data, row, 'returned', by, { note: body.note, from, to: placeName(data, row) });
      if (worse) {
        const description = body.note.trim() || 'Damaged when it came back';
        incident(data, row, { kind: 'damage', happenedOn: today(), description }, by);
      }
      writeAsset({ data, context }, row, 'updated', {
        changes: [{ field: 'custodian', before: from, after: null }],
        why: body.note,
      });
    },
    view: seen,
  }),

  change<AssetTransferInput, AssetRow>({
    path: '/assets/records/:assetId/transfer',
    permission: null,
    allowed: allowedTo('assets.assign'),
    shape: { ...command, ...place, custodian: shape.nullable(custodian), reason },
    find: findAsset('assets.assign'),
    refusal: ({ data, context, body, row }) => {
      const blocked = refuse(data, row, 'transfer');
      if (blocked) return blocked;
      // Something damaged may be moved to where it is repaired, but is not handed to anybody.
      if (body.custodian && row.condition === 'damaged') return no('status', 'damaged');
      const problems = wrong(
        placeProblems(data, context, 'assets.assign', body, row),
        body.custodian ? custodianProblems(data, body.custodian) : {},
      );
      if (problems) return problems;
      const now = custodyOf(row);
      const { custodian: next } = body;
      if (next && now && next.custodianId === now.memberId && next.department === now.department) {
        return no('custodian', 'same_custodian');
      }
      const stays =
        body.campusId === row.campusId &&
        body.roomId === row.roomId &&
        body.place.trim() === row.place;
      return stays && !next ? no('campusId', 'nothing_changed') : null;
    },
    versionOf,
    run: ({ data, context, body, row }) => {
      const by = nowBy(context);
      const before = { place: placeName(data, row), custody: custodyOf(row) };
      placeIn(row, body);
      const after = placeName(data, row);
      const moved = before.place.en !== after.en;
      const had = before.custody ? custodianName(data, before.custody) : null;
      if (body.custodian) {
        takeFrom(row, body.reason, by);
        const custody = giveTo(
          row,
          { ...toMember(body.custodian), purpose: body.reason, expectedReturnOn: null },
          by,
        );
        happened(data, row, 'transferred', by, {
          note: body.reason,
          from: had ?? before.place,
          to: custodianName(data, custody),
        });
        tellCustodian(data, row, custody.memberId);
      }
      if (moved || !body.custodian) {
        happened(data, row, 'transferred', by, {
          note: body.reason,
          from: before.place,
          to: after,
        });
      }
      row.version += 1;
      const now = custodyOf(row);
      writeAsset({ data, context }, row, 'updated', {
        changes: changesBetween(
          data,
          { place: before.place, custodian: had },
          { place: after, custodian: now ? custodianName(data, now) : null },
        ),
        why: body.reason,
      });
    },
    view: seen,
  }),

  change<AssetIncidentInput, AssetRow>({
    path: '/assets/records/:assetId/incidents',
    permission: null,
    allowed: allowedTo('assets.manage'),
    shape: {
      ...command,
      kind: shape.oneOf(['damage', 'loss', 'theft']),
      happenedOn: shape.day,
      description: reason,
    },
    find: findAsset('assets.manage'),
    refusal: ({ data, body, row }) =>
      refuse(data, row, 'report_incident') ??
      wrong(
        body.happenedOn > today()
          ? { happenedOn: 'future' }
          : body.happenedOn < row.acquiredOn
            ? { happenedOn: 'before_purchase' }
            : {},
      ),
    versionOf,
    run: ({ data, context, body, row }) => {
      incident(data, row, body, nowBy(context));
      row.version += 1;
      writeAsset({ data, context }, row, 'status_changed', {
        changes: [{ field: 'status', before: null, after: { en: body.kind, bn: body.kind } }],
        why: body.description,
      });
    },
    view: seen,
  }),

  change<AssetRecoveryInput, AssetRow>({
    path: '/assets/records/:assetId/recovery',
    permission: null,
    allowed: allowedTo('assets.manage'),
    shape: { ...command, condition, ...place, note: reason },
    find: findAsset('assets.manage'),
    refusal: ({ data, context, body, row }) => {
      const blocked = refuse(data, row, 'recover');
      if (blocked) return blocked;
      // Otherwise a request to write off something that is here again could still be carried out.
      const leaving = data.assets.disposals.some(
        (item) =>
          item.assetId === row.id && (item.status === 'requested' || item.status === 'approved'),
      );
      if (leaving) return no('status', 'disposal_open');
      return wrong(placeProblems(data, context, 'assets.manage', body, row));
    },
    versionOf,
    run: ({ data, context, body, row }) => {
      const by = nowBy(context);
      row.missing = false;
      row.condition = body.condition;
      placeIn(row, body);
      settleIncidents(row, ['loss', 'theft'], body.note, by);
      row.version += 1;
      happened(data, row, 'recovered', by, { note: body.note, to: placeName(data, row) });
      writeAsset({ data, context }, row, 'status_changed', { why: body.note });
    },
    view: seen,
  }),
];

function tellCustodian(data: Dataset, row: AssetRow, memberId: string | null) {
  const member = data.members.find((item) => item.id === memberId);
  if (!member) return;
  tell(
    data,
    {
      en: `You were given ${row.name.en} (${row.tag}). Please confirm.`,
      bn: `আপনাকে ${row.name.bn} (${row.tag}) দেওয়া হয়েছে। নিশ্চিত করুন।`,
    },
    { userId: member.userId },
    'my_assets',
  );
}

/* ----------------------------------------------------------- What I was given */

/** Whoever works here sees what they hold, and nothing else of the register. */
const forMyself = ({ session }: Context) =>
  can(session, 'staff.self') ? null : problem(403, 'forbidden', 'Requires staff.self');
const mine = (data: Dataset, { session }: Context) => {
  const member = ownStaff(data, session);
  return member
    ? data.assets.records.filter((row) => custodyOf(row)?.memberId === member.id)
    : undefined;
};

const own = [
  reading('/assets/mine', null, (context) => {
    const denied = forMyself(context);
    if (denied) return denied;
    const data = context.read();
    const rows = mine(data, context);
    return rows ? { items: context.empty ? [] : rows.map((row) => ownView(data, row)) } : missing();
  }),
  change<FinanceCommand, AssetRow>({
    path: '/assets/mine/:assetId/acknowledgment',
    permission: null,
    allowed: forMyself,
    shape: command,
    find: (data, context, { assetId }) => mine(data, context)?.find((row) => row.id === assetId),
    refusal: ({ row }) => (custodyOf(row)!.acknowledgedAt ? no('status', 'acknowledged') : null),
    versionOf,
    run: ({ data, context, row }) => {
      const by = nowBy(context);
      custodyOf(row)!.acknowledgedAt = by.at;
      row.version += 1;
      happened(data, row, 'acknowledged', by);
      writeAsset({ data, context }, row, 'verified');
    },
    view: ({ data, row }) => ownView(data, row),
  }),
];

export const assetRegisterHandlers = [...reads, ...lists, ...registrations, ...changes, ...own];
