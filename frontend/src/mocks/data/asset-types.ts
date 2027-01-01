import type {
  AssetCondition,
  AssetDisposalMethod,
  AssetDisposalStatus,
  AssetDocumentKind,
  AssetEventKind,
  AssetFinding,
  AssetIncidentKind,
  AssetMaintenanceKind,
  AssetMaintenanceStatus,
  AssetMethod,
  AssetResolution,
  AssetVerificationStatus,
  Department,
  LocalizedText,
} from '@/api/types';

export interface AssetCategoryRow {
  id: string;
  version: number;
  name: LocalizedText;
  usefulLifeMonths: number | null;
  residualPercent: number;
  status: 'active' | 'archived';
}

export interface AssetPlaceRow {
  campusId: string;
  roomId: string | null;
  place: string;
}

/** One custodian for one stretch of time. The one without an end is the present one. */
export interface AssetCustodyRow {
  id: string;
  /** A membership, or null when a department has it. */
  memberId: string | null;
  department: Department | null;
  since: string;
  byId: string;
  purpose: string;
  expectedReturnOn: string | null;
  acknowledgedAt: string | null;
  condition: AssetCondition;
  endedAt: string | null;
  endedById: string | null;
  endNote: string;
  endCondition: AssetCondition | null;
}

export interface AssetIncidentRow {
  id: string;
  kind: AssetIncidentKind;
  happenedOn: string;
  description: string;
  reportedAt: string;
  reportedById: string;
  settledAt: string | null;
  settledNote: string;
}

/** Its state is never saved. It follows from what is saved here and from the work on it. */
export interface AssetRow extends AssetPlaceRow {
  id: string;
  version: number;
  tag: string;
  name: LocalizedText;
  description: string;
  categoryId: string;
  serialNumber: string;
  manufacturer: string;
  model: string;
  condition: AssetCondition;
  department: Department;
  acquiredOn: string;
  method: AssetMethod;
  costMinor: number | null;
  warrantyUntil: string | null;
  origin: {
    batchId: string;
    /** The line of the issue and the unit of it. Together they can be registered only once. */
    sourceId: string | null;
    unit: number | null;
    note: string;
    byId: string;
    at: string;
  };
  missing: boolean;
  disposedAt: string | null;
  lastVerifiedOn: string | null;
  custodies: AssetCustodyRow[];
  incidents: AssetIncidentRow[];
  documents: {
    id: string;
    title: string;
    kind: AssetDocumentKind;
    reference: string;
    addedAt: string;
    addedById: string;
  }[];
}

export interface AssetMaintenanceRow {
  id: string;
  version: number;
  number: string;
  kind: AssetMaintenanceKind;
  status: AssetMaintenanceStatus;
  assetId: string;
  description: string;
  dueOn: string | null;
  provider: string;
  repeatMonths: number | null;
  estimatedCostMinor: number | null;
  costMinor: number | null;
  createdAt: string;
  createdById: string;
  startedAt: string | null;
  completedOn: string | null;
  closedAt: string | null;
  closedById: string | null;
  result: string;
  condition: AssetCondition | null;
}

export interface AssetVerificationLineRow {
  version: number;
  assetId: string;
  /** Where it should have been and who had it when the check began. */
  place: AssetPlaceRow;
  custodian: LocalizedText | null;
  finding: AssetFinding | null;
  note: string;
  checkedAt: string | null;
  checkedById: string | null;
  resolution: AssetResolution | null;
  resolutionNote: string;
  resolvedAt: string | null;
  resolvedById: string | null;
}

export interface AssetVerificationRow {
  id: string;
  version: number;
  number: string;
  title: string;
  status: AssetVerificationStatus;
  campusId: string;
  roomId: string | null;
  department: Department | null;
  categoryId: string | null;
  startedAt: string;
  startedById: string;
  finishedAt: string | null;
  closedAt: string | null;
  cancelReason: string;
  lines: AssetVerificationLineRow[];
}

export interface AssetDisposalRow {
  id: string;
  version: number;
  number: string;
  assetId: string;
  method: AssetDisposalMethod;
  status: AssetDisposalStatus;
  reason: string;
  support: string;
  requestedAt: string;
  requestedById: string;
  decidedAt: string | null;
  decidedById: string | null;
  decisionNote: string;
  closedAt: string | null;
  closedById: string | null;
  closingNote: string;
}

/** Only ever added to. */
export interface AssetEventRow {
  id: string;
  kind: AssetEventKind;
  assetId: string;
  at: string;
  byId: string;
  note: string;
  from: LocalizedText | null;
  to: LocalizedText | null;
}

export interface AssetData {
  assets: {
    settings: { version: number; tagPrefix: string; verifyEveryMonths: number };
    /** Numbers the tags. Never goes back, so a tag is never given twice. */
    tags: number;
    categories: AssetCategoryRow[];
    records: AssetRow[];
    maintenance: AssetMaintenanceRow[];
    verifications: AssetVerificationRow[];
    disposals: AssetDisposalRow[];
    events: AssetEventRow[];
  };
}
