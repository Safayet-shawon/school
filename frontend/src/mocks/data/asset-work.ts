import type {
  AssetAction,
  AssetCondition,
  AssetCustodyTarget,
  AssetEventKind,
  AssetIncidentKind,
  Department,
  LocalizedText,
} from '@/api/types';
import { addMonths } from '@/platform/assets/value';
import { nextTag, refusalOf, type AssetFacts } from '@/platform/assets/rules';
import type {
  AssetCustodyRow,
  AssetMaintenanceRow,
  AssetPlaceRow,
  AssetRow,
  AssetVerificationLineRow,
} from './asset-types';
import type { Doing } from './finance';
import { nextDocument } from './ledger';
import { no } from './stock-work';
import type { Dataset } from './types';

/* ------------------------------------------------------- What is so right now */

export const assetBy = (data: Dataset, id: string) =>
  data.assets.records.find((row) => row.id === id);
export const custodyOf = (row: AssetRow) => row.custodies.find((item) => item.endedAt === null);

const jobsOf = (data: Dataset, assetId: string) =>
  data.assets.maintenance.filter((job) => job.assetId === assetId);
export const isOpen = (job: AssetMaintenanceRow) =>
  job.status === 'scheduled' || job.status === 'reported' || job.status === 'in_progress';
export const isLeaving = (data: Dataset, assetId: string) =>
  data.assets.disposals.some(
    (row) => row.assetId === assetId && (row.status === 'requested' || row.status === 'approved'),
  );

export const factsOf = (data: Dataset, row: AssetRow): AssetFacts => ({
  disposed: row.disposedAt !== null,
  missing: row.missing,
  condition: row.condition,
  held: custodyOf(row) !== undefined,
  inWork: jobsOf(data, row.id).some((job) => job.status === 'in_progress'),
  leaving: isLeaving(data, row.id),
});

/** Answers with the reason a step is refused, in the form every handler uses. */
export function refuse(data: Dataset, row: AssetRow, action: AssetAction) {
  const why = refusalOf(action, factsOf(data, row));
  return why ? no('status', why) : null;
}

/** The day by which somebody should have seen it again. */
export const verifyBy = (data: Dataset, row: AssetRow) =>
  addMonths(
    row.lastVerifiedOn ?? row.origin.at.slice(0, 10),
    data.assets.settings.verifyEveryMonths,
  );
export const verificationDue = (data: Dataset, row: AssetRow, today: string) =>
  row.disposedAt === null && !row.missing && verifyBy(data, row) <= today;

/* ------------------------------------------------------------------ Names */

export const departmentNames: Record<Department, LocalizedText> = {
  administration: { en: 'Administration', bn: 'প্রশাসন' },
  academic: { en: 'Academic office', bn: 'শিক্ষা অফিস' },
  science: { en: 'Science', bn: 'বিজ্ঞান' },
  ict: { en: 'ICT', bn: 'আইসিটি' },
  sports: { en: 'Sports', bn: 'ক্রীড়া' },
  examinations: { en: 'Examinations', bn: 'পরীক্ষা' },
  accounts: { en: 'Accounts', bn: 'হিসাব' },
  shop: { en: 'School shop', bn: 'স্কুলের দোকান' },
};

export function custodianName(
  data: Dataset,
  custody: Pick<AssetCustodyRow, 'memberId' | 'department'>,
): LocalizedText {
  if (custody.department) return departmentNames[custody.department];
  const member = data.members.find((row) => row.id === custody.memberId);
  return (member && data.people[member.userId]?.name) ?? { en: '—', bn: '—' };
}

export function placeName(data: Dataset, { campusId, roomId, place }: AssetPlaceRow) {
  const campus = data.campuses.find((row) => row.id === campusId)?.name;
  const room = data.rooms.find((row) => row.id === roomId)?.name;
  const join = (language: 'en' | 'bn') =>
    [campus?.[language], room?.[language], place].filter(Boolean).join(', ');
  return { en: join('en'), bn: join('bn') };
}

/* ---------------------------------------------------------------- History */

/** Adds one line to the history. It never holds an amount, because not everybody may see one. */
export function happened(
  data: Dataset,
  row: AssetRow,
  kind: AssetEventKind,
  { at, byId }: Doing,
  {
    note = '',
    from = null,
    to = null,
  }: Partial<Record<'from' | 'to', LocalizedText | null>> & {
    note?: string;
  } = {},
) {
  const id = `aev_${data.institution}_${String(data.assets.events.length + 1).padStart(6, '0')}`;
  data.assets.events.push({ id, kind, assetId: row.id, at, byId, note: note.trim(), from, to });
}

/* --------------------------------------------------------------- The steps */

export function freshTag(data: Dataset) {
  const { settings, records } = data.assets;
  let tag: string;
  do {
    data.assets.tags += 1;
    tag = nextTag(settings.tagPrefix, data.assets.tags);
  } while (records.some((row) => row.tag === tag));
  return tag;
}

export type NewAsset = Omit<
  AssetRow,
  'version' | 'missing' | 'disposedAt' | 'lastVerifiedOn' | 'custodies' | 'incidents' | 'documents'
>;

export function register(data: Dataset, input: NewAsset, doing: Doing) {
  const row: AssetRow = {
    ...input,
    version: 1,
    missing: false,
    disposedAt: null,
    lastVerifiedOn: null,
    custodies: [],
    incidents: [],
    documents: [],
  };
  data.assets.records.push(row);
  happened(data, row, 'registered', doing, { note: input.origin.note, to: placeName(data, row) });
  return row;
}

interface Handover extends Pick<AssetCustodyTarget, 'kind'> {
  memberId: string | null;
  department: Department | null;
  purpose: string;
  expectedReturnOn: string | null;
}

export function giveTo(row: AssetRow, to: Handover, { at, byId }: Doing) {
  const custody: AssetCustodyRow = {
    id: `acu_${row.id}_${row.custodies.length + 1}`,
    memberId: to.kind === 'person' ? to.memberId : null,
    department: to.kind === 'department' ? to.department : null,
    since: at,
    byId,
    purpose: to.purpose.trim(),
    expectedReturnOn: to.expectedReturnOn,
    acknowledgedAt: null,
    condition: row.condition,
    endedAt: null,
    endedById: null,
    endNote: '',
    endCondition: null,
  };
  row.custodies.push(custody);
  return custody;
}

export function takeFrom(row: AssetRow, note: string, { at, byId }: Doing) {
  const custody = custodyOf(row);
  if (!custody) return undefined;
  custody.endedAt = at;
  custody.endedById = byId;
  custody.endNote = note.trim();
  custody.endCondition = row.condition;
  return custody;
}

export const placeIn = (row: AssetRow, { campusId, roomId, place }: AssetPlaceRow) =>
  Object.assign(row, { campusId, roomId, place: place.trim() });

/**
 * Damage changes the condition. Loss and theft also end the custody, which stays in the history
 * with the name of whoever had it, so nobody is shown with something that is gone.
 */
export function incident(
  data: Dataset,
  row: AssetRow,
  input: { kind: AssetIncidentKind; happenedOn: string; description: string },
  doing: Doing,
) {
  const description = input.description.trim();
  row.incidents.push({
    id: `ain_${row.id}_${row.incidents.length + 1}`,
    kind: input.kind,
    happenedOn: input.happenedOn,
    description,
    reportedAt: doing.at,
    reportedById: doing.byId,
    settledAt: null,
    settledNote: '',
  });
  if (input.kind === 'damage') {
    row.condition = 'damaged';
    happened(data, row, 'damaged', doing, { note: description });
    return;
  }
  const custody = takeFrom(row, description, doing);
  row.missing = true;
  happened(data, row, 'missing', doing, {
    note: description,
    from: custody ? custodianName(data, custody) : null,
  });
}

export function settleIncidents(
  row: AssetRow,
  kinds: readonly AssetIncidentKind[],
  note: string,
  { at }: Doing,
) {
  for (const item of row.incidents) {
    if (item.settledAt !== null || !kinds.includes(item.kind)) continue;
    item.settledAt = at;
    item.settledNote = note.trim();
  }
}

export type NewJob = Pick<
  AssetMaintenanceRow,
  'kind' | 'assetId' | 'description' | 'dueOn' | 'provider' | 'repeatMonths' | 'estimatedCostMinor'
>;

export function planWork(data: Dataset, input: NewJob, doing: Doing) {
  const job: AssetMaintenanceRow = {
    ...nextDocument(data, 'AMT', doing.at),
    ...input,
    description: input.description.trim(),
    provider: input.provider.trim(),
    version: 1,
    status: input.kind === 'repair' ? 'reported' : 'scheduled',
    costMinor: null,
    createdAt: doing.at,
    createdById: doing.byId,
    startedAt: null,
    completedOn: null,
    closedAt: null,
    closedById: null,
    result: '',
    condition: null,
  };
  data.assets.maintenance.push(job);
  happened(
    data,
    assetBy(data, input.assetId)!,
    input.kind === 'repair' ? 'fault_reported' : 'maintenance_planned',
    doing,
    { note: `${job.number}: ${job.description}` },
  );
  return job;
}

export function startWork(data: Dataset, job: AssetMaintenanceRow, provider: string, doing: Doing) {
  job.status = 'in_progress';
  job.startedAt = doing.at;
  job.provider = provider.trim() || job.provider;
  happened(data, assetBy(data, job.assetId)!, 'maintenance_started', doing, { note: job.number });
}

/** Work that comes round again plans its next date when it is finished, and only then. */
export function finishWork(
  data: Dataset,
  job: AssetMaintenanceRow,
  done: {
    completedOn: string;
    result: string;
    condition: AssetCondition;
    costMinor: number | null;
  },
  doing: Doing,
) {
  const row = assetBy(data, job.assetId)!;
  Object.assign(job, {
    status: 'completed',
    completedOn: done.completedOn,
    closedAt: doing.at,
    closedById: doing.byId,
    result: done.result.trim(),
    condition: done.condition,
    costMinor: done.costMinor,
  });
  row.condition = done.condition;
  if (done.condition !== 'damaged') settleIncidents(row, ['damage'], done.result, doing);
  happened(data, row, 'maintenance_completed', doing, { note: `${job.number}: ${job.result}` });
  if (job.repeatMonths !== null) {
    const { kind, assetId, description, provider, repeatMonths, estimatedCostMinor } = job;
    const dueOn = addMonths(done.completedOn, repeatMonths);
    planWork(
      data,
      { kind, assetId, description, provider, repeatMonths, estimatedCostMinor, dueOn },
      doing,
    );
  }
}

export function callOff(data: Dataset, job: AssetMaintenanceRow, reason: string, doing: Doing) {
  job.status = 'cancelled';
  job.closedAt = doing.at;
  job.closedById = doing.byId;
  job.result = reason.trim();
  const row = assetBy(data, job.assetId)!;
  happened(data, row, 'maintenance_cancelled', doing, { note: `${job.number}: ${job.result}` });
}

/** The end. Work that was only planned falls away, and everything else stays as it was. */
export function dispose(data: Dataset, row: AssetRow, note: string, doing: Doing) {
  for (const job of jobsOf(data, row.id)) {
    if (!isOpen(job)) continue;
    callOff(data, job, note, doing);
    job.version += 1;
  }
  row.disposedAt = doing.at;
  row.version += 1;
  happened(data, row, 'disposed', doing, { note });
}

/** What a check expects to find, kept as it was when the check began. */
export function lineFor(data: Dataset, row: AssetRow): AssetVerificationLineRow {
  const custody = custodyOf(row);
  return {
    version: 1,
    assetId: row.id,
    place: { campusId: row.campusId, roomId: row.roomId, place: row.place },
    custodian: custody ? custodianName(data, custody) : null,
    finding: null,
    note: '',
    checkedAt: null,
    checkedById: null,
    resolution: null,
    resolutionNote: '',
    resolvedAt: null,
    resolvedById: null,
  };
}
