import type {
  Asset,
  AssetAction,
  AssetCategory,
  AssetCustodian,
  AssetCustody,
  AssetDetail,
  AssetDisposal,
  AssetEvent,
  AssetGroup,
  AssetMaintenance,
  AssetOverview,
  AssetPlace,
  AssetRef,
  AssetRoom,
  AssetSetup,
  AssetSource,
  AssetVerification,
  AssetVerificationLine,
  LocalizedText,
  NamedRef,
  OwnAsset,
  Permission,
  Session,
} from '@/api/types';
import { reachesAssets, reachesCampus } from '@/platform/assets/access';
import { actionPermission, refusalOf, statusOf } from '@/platform/assets/rules';
import { estimateOf, unitCost } from '@/platform/assets/value';
import { sumOf } from '@/platform/finance/money';
import { today } from '../clock';
import type {
  AssetCategoryRow,
  AssetCustodyRow,
  AssetDisposalRow,
  AssetEventRow,
  AssetMaintenanceRow,
  AssetPlaceRow,
  AssetRow,
  AssetVerificationLineRow,
  AssetVerificationRow,
} from './asset-types';
import {
  assetBy,
  custodianName,
  custodyOf,
  departmentNames,
  factsOf,
  isOpen,
  verificationDue,
} from './asset-work';
import { assetViews } from './inventory-views';
import { actorName } from './names';
import { employmentOf, staffOf, worksOn } from './staff';
import type { Dataset } from './types';

/* ----------------------------------------------------------------- Who sees */

/**
 * The only way from a request to the assets. Everything else starts here, lists, figures, searches
 * and files alike, so none of them can tell more than the register itself.
 */
export const visibleAssets = (data: Dataset, session: Session) =>
  data.assets.records.filter((row) => reachesCampus(session, 'assets.view', row.campusId));

/** For a step: the asset has to be visible, and the step allowed where it stands. */
export function assetFor(
  data: Dataset,
  session: Session,
  id: string | undefined,
  permission: Permission = 'assets.view',
) {
  const row = id === undefined ? undefined : assetBy(data, id);
  return row &&
    reachesCampus(session, 'assets.view', row.campusId) &&
    reachesCampus(session, permission, row.campusId)
    ? row
    : undefined;
}

const seesCost = (session: Session, campusId: string) =>
  reachesCampus(session, 'assets.costs', campusId);

/* -------------------------------------------------------------- Small parts */

const person = (data: Dataset, id: string): NamedRef => ({ id, name: actorName(data, id) });
const maybePerson = (data: Dataset, id: string | null) => (id === null ? null : person(data, id));
const unknown: LocalizedText = { en: '—', bn: '—' };
const named = (rows: readonly { id: string; name: LocalizedText }[], id: string): NamedRef => ({
  id,
  name: rows.find((row) => row.id === id)?.name ?? unknown,
});
const day = () => today();

export const roomView = (row: Dataset['rooms'][number]): AssetRoom => ({
  id: row.id,
  name: row.name,
  code: row.code,
  building: row.building,
  campusId: row.campusId,
});
const roomOf = (data: Dataset, id: string | null) => {
  const room = data.rooms.find((row) => row.id === id);
  return room ? roomView(room) : null;
};
const placeView = (data: Dataset, row: AssetPlaceRow): AssetPlace => ({
  campus: named(data.campuses, row.campusId),
  room: roomOf(data, row.roomId),
  place: row.place,
});
export const refOf = (data: Dataset, assetId: string): AssetRef => {
  const { id, tag, name } = assetBy(data, assetId)!;
  return { id, tag, name };
};

/** A name and a title. Pay, papers, contacts and leave are nobody's business here. */
const custodianView = (data: Dataset, member: Dataset['members'][number]): AssetCustodian => ({
  id: member.id,
  name: data.people[member.userId]?.name ?? unknown,
  title: member.title,
});
/** Who may be given something today. */
export const custodiansOf = (data: Dataset) =>
  staffOf(data).filter(
    (row) => row.status === 'active' && worksOn(employmentOf(data, row.id), today()),
  );
export const custodianList = (data: Dataset, q: string | null) => {
  const wanted = q?.trim().toLowerCase() ?? '';
  return custodiansOf(data)
    .map((row) => custodianView(data, row))
    .filter(({ name, title }) =>
      [name.en, name.bn, title.en, title.bn].some((word) => word.toLowerCase().includes(wanted)),
    );
};

function custodyView(data: Dataset, row: AssetCustodyRow): AssetCustody {
  const member = data.members.find((item) => item.id === row.memberId);
  return {
    id: row.id,
    kind: row.department ? 'department' : 'person',
    person: member ? custodianView(data, member) : null,
    department: row.department,
    since: row.since,
    by: person(data, row.byId),
    purpose: row.purpose,
    expectedReturnOn: row.expectedReturnOn,
    acknowledgedAt: row.acknowledgedAt,
    condition: row.condition,
    endedAt: row.endedAt,
    endedBy: maybePerson(data, row.endedById),
    endNote: row.endNote,
    endCondition: row.endCondition,
  };
}

/* ------------------------------------------------------------ One and many */

const categoryOf = (data: Dataset, id: string) =>
  data.assets.categories.find((row) => row.id === id);

/** As of today, or of the day it left. */
function estimateFor(data: Dataset, row: AssetRow) {
  const category = categoryOf(data, row.categoryId);
  return estimateOf({
    costMinor: row.costMinor,
    acquiredOn: row.acquiredOn,
    usefulLifeMonths: category?.usefulLifeMonths ?? null,
    residualPercent: category?.residualPercent ?? 0,
    on: row.disposedAt?.slice(0, 10) ?? day(),
  });
}

export function assetView(data: Dataset, row: AssetRow, session: Session): Asset {
  const custody = custodyOf(row);
  const costs = seesCost(session, row.campusId);
  const due = data.assets.maintenance
    .filter((job) => job.assetId === row.id && job.status !== 'in_progress' && isOpen(job))
    .flatMap((job) => job.dueOn ?? [])
    .sort();
  return {
    id: row.id,
    version: row.version,
    tag: row.tag,
    name: row.name,
    category: named(data.assets.categories, row.categoryId),
    serialNumber: row.serialNumber,
    status: statusOf(factsOf(data, row)),
    condition: row.condition,
    department: row.department,
    place: placeView(data, row),
    custody: custody ? custodyView(data, custody) : null,
    method: row.method,
    acquiredOn: row.acquiredOn,
    costMinor: costs ? row.costMinor : null,
    estimatedValueMinor: costs ? (estimateFor(data, row)?.valueMinor ?? null) : null,
    warrantyUntil: row.warrantyUntil,
    nextMaintenanceOn: due[0] ?? null,
    lastVerifiedOn: row.lastVerifiedOn,
    verificationDue: verificationDue(data, row, day()),
  };
}

/** The register with its filters. Files use it as well, so both always hold the same assets. */
export function assetsFor(data: Dataset, session: Session, params: URLSearchParams): Asset[] {
  const get = (key: string) => params.get(key) || null;
  const wanted = get('q')?.trim().toLowerCase();
  const same = (key: string, value: string | null) => !get(key) || get(key) === value;
  const found = visibleAssets(data, session).filter((row) => {
    const custody = custodyOf(row);
    const status = statusOf(factsOf(data, row));
    if (get('status') ? status !== get('status') : status === 'disposed') return false;
    if (get('custody') && (get('custody') === 'assigned') !== Boolean(custody)) return false;
    if (get('verification') === 'due' && !verificationDue(data, row, day())) return false;
    if (!same('categoryId', row.categoryId) || !same('department', row.department)) return false;
    if (!same('campusId', row.campusId) || !same('roomId', row.roomId)) return false;
    if (!same('condition', row.condition) || !same('method', row.method)) return false;
    if (!same('custodianId', custody?.memberId ?? null)) return false;
    const who = custody ? custodianName(data, custody) : unknown;
    const words = [
      row.tag,
      row.name.en,
      row.name.bn,
      row.serialNumber,
      row.manufacturer,
      row.model,
    ];
    return (
      !wanted || [...words, who.en, who.bn].some((word) => word.toLowerCase().includes(wanted))
    );
  });
  const rows = found.map((row) => assetView(data, row, session));
  switch (get('sort')) {
    case 'name':
      return rows.sort((a, b) => a.name.en.localeCompare(b.name.en) || a.tag.localeCompare(b.tag));
    case 'newest':
      return rows.sort(
        (a, b) => b.acquiredOn.localeCompare(a.acquiredOn) || a.tag.localeCompare(b.tag),
      );
    case 'value':
      // Somebody who may not see an amount cannot learn the order of the amounts either.
      return rows.sort(
        (a, b) => (b.costMinor ?? -1) - (a.costMinor ?? -1) || a.tag.localeCompare(b.tag),
      );
    default:
      return rows.sort((a, b) => a.tag.localeCompare(b.tag));
  }
}

/** The purchase order behind a line of an issue, found through the goods that left the store. */
function purchaseOf(data: Dataset, issueId: string, itemId: string) {
  const { movements, lots, deliveries, orders } = data.inventory;
  const left = movements.find(
    (row) => row.source.kind === 'issue' && row.source.id === issueId && row.itemId === itemId,
  );
  for (const { lotId } of left?.lines ?? []) {
    const lineId = lots.find((lot) => lot.id === lotId)?.deliveryLineId;
    const delivery = lineId && deliveries.find((row) => row.lines.some(({ id }) => id === lineId));
    const order = delivery && orders.find((row) => row.id === delivery.orderId);
    if (order) return { id: order.id, number: order.number };
  }
  return null;
}

export function sourcesOf(data: Dataset, session: Session): AssetSource[] {
  const costs = reachesCampus(session, 'assets.costs', '');
  return assetViews(data).map((source) => {
    const taken = data.assets.records
      .filter((row) => row.origin.sourceId === source.id)
      .map((row) => row.origin.unit!)
      .sort((a, b) => a - b);
    const { id, item, quantity, issuedOn, issue, department, recipient, valueMinor } = source;
    return {
      id,
      item,
      quantity,
      registeredUnits: taken,
      remaining: quantity - taken.length,
      issuedOn,
      issue,
      purchase: purchaseOf(data, issue.id, item.id),
      department,
      recipient,
      valueMinor: costs ? valueMinor : null,
      registeredMinor: costs ? sumOf(taken, (unit) => unitCost(valueMinor, quantity, unit)) : null,
    };
  });
}

function originView(data: Dataset, { origin }: AssetRow): AssetDetail['origin'] {
  const source = assetViews(data).find((row) => row.id === origin.sourceId);
  return {
    sourceId: origin.sourceId,
    unit: origin.unit,
    units: source?.quantity ?? null,
    issue: source?.issue ?? null,
    purchase: source ? purchaseOf(data, source.issue.id, source.item.id) : null,
    note: origin.note,
    registeredBy: person(data, origin.byId),
    registeredAt: origin.at,
  };
}

const actions = Object.keys(actionPermission) as AssetAction[];
function allowedActions(data: Dataset, row: AssetRow, session: Session) {
  const facts = factsOf(data, row);
  return actions.filter(
    (action) =>
      reachesCampus(session, actionPermission[action], row.campusId) &&
      refusalOf(action, facts) === null &&
      (action !== 'correct_cost' ||
        (row.method !== 'procurement' && seesCost(session, row.campusId))),
  );
}

export const eventView = (data: Dataset, row: AssetEventRow): AssetEvent => ({
  id: row.id,
  kind: row.kind,
  asset: refOf(data, row.assetId),
  at: row.at,
  by: person(data, row.byId),
  note: row.note,
  from: row.from,
  to: row.to,
});
/** The newest first. What happened in the same moment stays in its order. */
export const eventsOf = (data: Dataset, assetIds: ReadonlySet<string>) =>
  data.assets.events
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => assetIds.has(row.assetId))
    .sort((a, b) => Date.parse(b.row.at) - Date.parse(a.row.at) || b.index - a.index)
    .map(({ row }) => row);

export function detailView(data: Dataset, row: AssetRow, session: Session): AssetDetail {
  const costs = seesCost(session, row.campusId);
  return {
    asset: assetView(data, row, session),
    description: row.description,
    manufacturer: row.manufacturer,
    model: row.model,
    origin: originView(data, row),
    costVisible: costs,
    currency: 'BDT',
    estimate: costs ? estimateFor(data, row) : null,
    documents: row.documents.map(({ addedById, ...rest }) => ({
      ...rest,
      addedBy: person(data, addedById),
    })),
    custodies: row.custodies.map((item) => custodyView(data, item)).reverse(),
    maintenance: data.assets.maintenance
      .filter((job) => job.assetId === row.id)
      .map((job) => maintenanceView(data, job, session))
      .reverse(),
    incidents: row.incidents
      .map(({ reportedById, ...rest }) => ({ ...rest, reportedBy: person(data, reportedById) }))
      .reverse(),
    disposals: data.assets.disposals
      .filter((item) => item.assetId === row.id)
      .map((item) => disposalView(data, item, session))
      .reverse(),
    events: eventsOf(data, new Set([row.id])).map((item) => eventView(data, item)),
    may: allowedActions(data, row, session),
  };
}

export function ownView(data: Dataset, row: AssetRow): OwnAsset {
  const custody = custodyOf(row)!;
  return {
    id: row.id,
    version: row.version,
    tag: row.tag,
    name: row.name,
    category: named(data.assets.categories, row.categoryId),
    condition: row.condition,
    place: placeView(data, row),
    since: custody.since,
    purpose: custody.purpose,
    expectedReturnOn: custody.expectedReturnOn,
    acknowledgedAt: custody.acknowledgedAt,
  };
}

/* ------------------------------------------------- Work, checks and disposals */

export function maintenanceView(
  data: Dataset,
  job: AssetMaintenanceRow,
  session: Session,
): AssetMaintenance {
  const costs = seesCost(session, assetBy(data, job.assetId)!.campusId);
  const { assetId, createdById, closedById, estimatedCostMinor, costMinor, ...rest } = job;
  return {
    ...rest,
    asset: refOf(data, assetId),
    overdue: isOpen(job) && job.dueOn !== null && job.dueOn < day(),
    estimatedCostMinor: costs ? estimatedCostMinor : null,
    costMinor: costs ? costMinor : null,
    createdBy: person(data, createdById),
    closedBy: maybePerson(data, closedById),
  };
}

const isDifference = (line: AssetVerificationLineRow) =>
  line.finding === 'missing' || line.finding === 'damaged';
export const isUnresolved = (line: AssetVerificationLineRow) =>
  isDifference(line) && line.resolution === null;

export function verificationView(data: Dataset, row: AssetVerificationRow): AssetVerification {
  const { lines, campusId, roomId, categoryId, startedById, ...rest } = row;
  const count = (check: (line: AssetVerificationLineRow) => boolean) => lines.filter(check).length;
  return {
    ...rest,
    campus: named(data.campuses, campusId),
    room: roomOf(data, roomId),
    category: categoryId === null ? null : named(data.assets.categories, categoryId),
    startedBy: person(data, startedById),
    expected: lines.length,
    found: count((line) => line.finding === 'found'),
    missing: count((line) => line.finding === 'missing'),
    damaged: count((line) => line.finding === 'damaged'),
    waiting: count((line) => line.finding === null),
    unresolved: count(isUnresolved),
  };
}

export const verificationLineView = (
  data: Dataset,
  line: AssetVerificationLineRow,
): AssetVerificationLine => ({
  version: line.version,
  asset: refOf(data, line.assetId),
  expectedPlace: placeView(data, line.place),
  expectedCustodian: line.custodian,
  finding: line.finding,
  note: line.note,
  checkedAt: line.checkedAt,
  checkedBy: maybePerson(data, line.checkedById),
  resolution: line.resolution,
  resolutionNote: line.resolutionNote,
  resolvedAt: line.resolvedAt,
  resolvedBy: maybePerson(data, line.resolvedById),
});

export function disposalView(
  data: Dataset,
  row: AssetDisposalRow,
  session: Session,
): AssetDisposal {
  const asset = assetBy(data, row.assetId)!;
  const { assetId, requestedById, decidedById, closedById, ...rest } = row;
  const reaches = (permission: Permission) => reachesCampus(session, permission, asset.campusId);
  const costs = seesCost(session, asset.campusId);
  const mine = requestedById === session.user.id;
  const waits = row.status === 'requested';
  const asks = reaches('assets.request_disposal');
  return {
    ...rest,
    asset: refOf(data, assetId),
    requestedBy: person(data, requestedById),
    decidedBy: maybePerson(data, decidedById),
    closedBy: maybePerson(data, closedById),
    costMinor: costs ? asset.costMinor : null,
    estimatedValueMinor: costs ? (estimateFor(data, asset)?.valueMinor ?? null) : null,
    may: [
      ...(waits && !mine && reaches('assets.approve_disposal') ? (['decide'] as const) : []),
      ...(row.status === 'approved' && asks ? (['complete'] as const) : []),
      ...((waits || row.status === 'approved') && asks ? (['cancel'] as const) : []),
    ],
  };
}

/* ----------------------------------------------------- Lists for forms, sums */

export const categoryView = (
  data: Dataset,
  row: AssetCategoryRow,
  session: Session,
): AssetCategory => ({
  ...row,
  assets: visibleAssets(data, session).filter(
    (item) => item.categoryId === row.id && item.disposedAt === null,
  ).length,
});

export function setupView(data: Dataset, session: Session): AssetSetup {
  const reaches = (campusId: string) => reachesCampus(session, 'assets.view', campusId);
  return {
    settings: data.assets.settings,
    categories: data.assets.categories.map((row) => categoryView(data, row, session)),
    campuses: data.campuses
      .filter((row) => row.status === 'active' && reaches(row.id))
      .map(({ id, name }) => ({ id, name })),
    rooms: data.rooms
      .filter((row) => row.status === 'active' && reaches(row.campusId))
      .map(roomView),
  };
}

export function overviewOf(data: Dataset, session: Session): AssetOverview {
  const rows = visibleAssets(data, session).map((row) => ({
    row,
    status: statusOf(factsOf(data, row)),
    held: custodyOf(row) !== undefined,
    costs: seesCost(session, row.campusId),
  }));
  const present = rows.filter(({ status }) => status !== 'disposed');
  const count = (status: (typeof rows)[number]['status']) =>
    rows.filter((item) => item.status === status).length;
  const ids = new Set(rows.map(({ row }) => row.id));
  const jobs = data.assets.maintenance.filter((job) => ids.has(job.assetId));
  // A sum over only some of the assets would look like the whole, so it is all or nothing.
  const everyCost = reachesAssets(session, 'assets.costs') && present.every(({ costs }) => costs);
  const valueOf = (list: typeof present) => ({
    costMinor: everyCost ? sumOf(list, ({ row }) => row.costMinor ?? 0) : null,
    estimatedValueMinor: everyCost
      ? sumOf(list, ({ row }) => estimateFor(data, row)?.valueMinor ?? 0)
      : null,
  });
  const groups = (
    keyOf: (row: AssetRow) => string | null,
    nameOf: (key: string) => LocalizedText,
  ): AssetGroup[] => {
    const found = new Map<string, typeof present>();
    for (const item of present) {
      const key = keyOf(item.row) ?? '';
      found.set(key, [...(found.get(key) ?? []), item]);
    }
    return [...found]
      .map(([id, list]) => ({
        id,
        name: id === '' ? null : nameOf(id),
        assets: list.length,
        ...valueOf(list),
      }))
      .sort((a, b) => b.assets - a.assets || a.id.localeCompare(b.id));
  };
  const all = valueOf(present);
  const held = present.filter((item) => item.held).length;
  return {
    today: day(),
    registered: present.length,
    inUse: count('in_use'),
    available: count('available'),
    assigned: held,
    unassigned: present.length - held,
    maintenance: count('maintenance'),
    damaged: count('damaged'),
    missing: count('missing'),
    disposed: count('disposed'),
    verificationDue: present.filter(({ row }) => verificationDue(data, row, day())).length,
    disposalsWaiting: data.assets.disposals.filter(
      (item) => item.status === 'requested' && ids.has(item.assetId),
    ).length,
    values:
      all.costMinor === null || all.estimatedValueMinor === null
        ? null
        : {
            costMinor: all.costMinor,
            estimatedValueMinor: all.estimatedValueMinor,
            withoutCost: present.filter(({ row }) => row.costMinor === null).length,
            withoutEstimate: present.filter(
              ({ row }) => row.costMinor !== null && estimateFor(data, row) === null,
            ).length,
            maintenanceMinor: sumOf(jobs, (job) => job.costMinor ?? 0),
          },
    byCategory: groups(
      (row) => row.categoryId,
      (id) => named(data.assets.categories, id).name,
    ),
    byDepartment: groups(
      (row) => row.department,
      (id) => departmentNames[id as AssetRow['department']],
    ),
    byCampus: groups(
      (row) => row.campusId,
      (id) => named(data.campuses, id).name,
    ),
    byRoom: groups(
      (row) => row.roomId,
      (id) => named(data.rooms, id).name,
    ),
    upcoming: jobs
      .filter((job) => isOpen(job) && job.status !== 'in_progress' && job.dueOn !== null)
      .sort((a, b) => a.dueOn!.localeCompare(b.dueOn!))
      .slice(0, 5)
      .map((job) => maintenanceView(data, job, session)),
    recent: eventsOf(data, ids)
      .slice(0, 8)
      .map((row) => eventView(data, row)),
  };
}
