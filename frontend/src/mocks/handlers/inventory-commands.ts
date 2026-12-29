import type {
  AppNotification,
  AuditResource,
  FinanceDecision,
  LocalizedText,
  Permission,
  Session,
} from '@/api/types';
import { clock } from '../clock';
import { audit } from '../data/audit';
import type { Refusal } from '../data/discipline';
import { may } from '../data/inventory-views';
import { plain } from '../data/names';
import { levelOf, stockOf } from '../data/stock';
import { no } from '../data/stock-work';
import type { Dataset } from '../data/types';
import { fieldsProblem, nextId, problem, type Context } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { refused } from './exam-commands';
import { amount } from './finance-billing';
import { change, doing } from './finance-commands';

/* --------------------------------------------------------------- What is sent */

export const reason = shape.words(500, { required: true });
export const price = shape.whole(1, 1_000_000_000);
export const units = shape.whole(1, 100_000);
export const someUnits = shape.whole(0, 100_000);
export const lines = (checks: Record<string, shape.Check>) =>
  shape.list(shape.record(checks), { most: 100, tooMany: 'too_many' });
export const command = { version: shape.version, submissionKey: shape.submissionKey };
export const decisionShape = {
  ...command,
  decision: shape.oneOf(['approved', 'rejected']),
  note: shape.words(500),
};
export { amount };
export const departments = [
  'administration',
  'academic',
  'science',
  'ict',
  'sports',
  'examinations',
  'accounts',
  'shop',
] as const;

/* ------------------------------------------------------------------ Who may */

/** For pages that more than one kind of work needs. Asked before the request is even read. */
export const anyOf =
  (...permissions: Permission[]) =>
  ({ session }: Context) =>
    permissions.some((permission) => may(session, permission))
      ? null
      : problem(403, 'forbidden', `Requires ${permissions.join(' or ')}`);

/* ------------------------------------------------------------ What was named */

/** Lines that name nothing, an unknown item or the same one twice. */
export function lineProblem(
  data: Dataset,
  rows: readonly { itemId: string }[],
  { archived = false } = {},
) {
  if (rows.length === 0) return fieldsProblem({ lines: 'nothing_chosen' });
  const fields: Fields = {};
  const seen = new Set<string>();
  rows.forEach(({ itemId }, index) => {
    const item = data.inventory.items.find((row) => row.id === itemId);
    if (!item || (item.status === 'archived' && !archived)) {
      fields[`lines.${index}.itemId`] = 'unknown';
    } else if (seen.has(itemId)) fields[`lines.${index}.itemId`] = 'twice';
    seen.add(itemId);
  });
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

export const openLocation = (data: Dataset, id: string) =>
  data.inventory.locations.find((row) => row.id === id && row.status === 'active');

export const matches = (q: string | null, ...words: (string | null | undefined)[]) => {
  const wanted = q?.trim().toLowerCase();
  return !wanted || words.some((word) => word?.toLowerCase().includes(wanted));
};
export const both = ({ en, bn }: LocalizedText) => [en, bn] as const;

/* -------------------------------------------------------------------- Telling */

export function tell(
  data: Dataset,
  title: LocalizedText,
  to: { permission: Permission } | { userId: string },
  target: AppNotification['target'],
) {
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'inventory',
    title,
    at: clock.now,
    target,
    to,
  });
}

/** Runs a change of stock and tells the storekeepers once when an item just became short. */
export function watchingStock<T>(data: Dataset, itemIds: readonly string[], run: () => T): T {
  const items = data.inventory.items.filter(
    (row) => itemIds.includes(row.id) && row.reorderLevel > 0,
  );
  const before = stockOf(data);
  const result = run();
  const after = stockOf(data);
  for (const item of items) {
    const now = levelOf(after, item.id).onHand;
    if (levelOf(before, item.id).onHand <= item.reorderLevel || now > item.reorderLevel) continue;
    tell(
      data,
      {
        en: `Running low: ${item.name.en}, ${now} left`,
        bn: `মজুত কমে গেছে: ${item.name.bn}, আর ${now.toLocaleString('bn-BD')}টি আছে`,
      },
      { permission: 'inventory.manage' },
      'stock_items',
    );
  }
  return result;
}

/* ------------------------------------------------------------------ Deciding */

interface Decided<Row> {
  path: string;
  param: string;
  permission: Permission;
  rows: (data: Dataset) => Row[];
  waiting: (row: Row, data: Dataset) => boolean;
  /** Everybody who had a hand in the request. None of them decides. */
  askedBy: (row: Row, data: Dataset) => readonly string[];
  /** What an approval sets off. When it refuses, the request stays as it was. */
  carryOut: (
    data: Dataset,
    row: Row,
    decision: { decision: 'approved' | 'rejected'; note: string; at: string; byId: string },
    session: Session,
  ) => Refusal | null | void;
  resource: AuditResource;
  target: AppNotification['target'];
  view: (data: Dataset, row: Row, context: Context) => object;
}

const words = {
  approved: { en: 'approved', bn: 'অনুমোদিত' },
  rejected: { en: 'refused', bn: 'প্রত্যাখ্যাত' },
} as const;

/** One way to decide for everything that has to be approved here. */
export const decision = <Row extends { id: string; version: number; number: string }>({
  path,
  param,
  permission,
  rows,
  waiting,
  askedBy,
  carryOut,
  resource,
  target,
  view,
}: Decided<Row>) =>
  change<FinanceDecision, Row>({
    path,
    permission,
    shape: decisionShape,
    find: (data, _, params) => rows(data).find((row) => row.id === params[param]),
    refusal: ({ context, data, body, row }) => {
      if (!waiting(row, data)) return no('status', 'state');
      if (askedBy(row, data).includes(context.session.user.id)) {
        return no('decision', 'self');
      }
      return body.decision === 'rejected' && !body.note.trim()
        ? fieldsProblem({ note: 'required' })
        : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const by = doing(context, clock.now);
      const note = body.note.trim();
      const decided = { decision: body.decision, note, ...by };
      const refusal = carryOut(data, row, decided, context.session);
      if (refusal) return refused(refusal);
      row.version += 1;
      audit(data, context.session, {
        action: 'decided',
        resource,
        resourceId: row.id,
        resourceName: plain(row.number),
        changes: [{ field: 'status', before: null, after: plain(body.decision) }],
        reason: note,
      });
      const { en, bn } = words[body.decision];
      for (const userId of new Set(askedBy(row, data))) {
        tell(
          data,
          { en: `${row.number} was ${en}`, bn: `${row.number} ${bn}` },
          { userId },
          target,
        );
      }
    },
    view: ({ context, data, row }) => view(data, row, context),
  });

/** Writes the outcome on a request that somebody asked for. */
export const settle = (
  row: {
    status: 'requested' | 'approved' | 'rejected';
    decidedById: string | null;
    decidedAt: string | null;
    decisionNote: string;
  },
  { decision: status, note, at, byId }: Parameters<Decided<object>['carryOut']>[2],
) => {
  row.status = status;
  row.decidedById = byId;
  row.decidedAt = at;
  row.decisionNote = note;
};

export const asked = ({ byId, at }: { byId: string; at: string }) =>
  ({
    version: 1,
    status: 'requested',
    requestedById: byId,
    requestedAt: at,
    decidedById: null,
    decidedAt: null,
    decisionNote: '',
  }) as const;
