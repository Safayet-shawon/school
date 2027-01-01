import type {
  AppNotification,
  AssetCustodyTarget,
  AuditAction,
  AuditChange,
  AuditResource,
  LocalizedText,
  Permission,
} from '@/api/types';
import { reachesAssets, reachesCampus } from '@/platform/assets/access';
import { tagOf, tagPattern } from '@/platform/assets/rules';
import { clock } from '../clock';
import type { AssetPlaceRow, AssetRow } from '../data/asset-types';
import { assetFor, custodiansOf } from '../data/asset-views';
import { audit } from '../data/audit';
import { plain } from '../data/names';
import type { Dataset } from '../data/types';
import { nextId, problem, type Context } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { command, departments } from './inventory-commands';

/* --------------------------------------------------------------- What is sent */

export const conditions = ['new', 'good', 'fair', 'poor', 'damaged'] as const;
export const condition = shape.oneOf(conditions);
export const department = shape.oneOf(departments);
export const cost = shape.nullable(shape.whole(0, 10_000_000_000));
export const maybeDay = shape.nullable(shape.day);
export const note = shape.words(500);
export const reason = shape.words(500, { required: true });
export const place = {
  campusId: shape.id,
  roomId: shape.nullable(shape.id),
  place: shape.words(120),
};
export const custodian = shape.record({
  kind: shape.oneOf(['person', 'department']),
  custodianId: shape.nullable(shape.id),
  department: shape.nullable(department),
});
export { command };

/* ------------------------------------------------------------------ Who may */

/**
 * Asked before the request is read. Every step needs the register as well as its own permission,
 * for the whole school or for some campuses. Which asset it reaches is asked again with the asset.
 */
export const allowedTo =
  (...permissions: Permission[]) =>
  ({ session }: Context) => {
    const lacking = (['assets.view', ...permissions] as Permission[]).find(
      (permission) => !reachesAssets(session, permission),
    );
    return lacking ? problem(403, 'forbidden', `Requires ${lacking}`) : null;
  };

/** Lists, settings and goods from the store belong to the whole school, not to one campus. */
export const allowedEverywhere =
  (permission: Permission) =>
  ({ session }: Context) =>
    reachesCampus(session, 'assets.view', '') && reachesCampus(session, permission, '')
      ? null
      : problem(403, 'forbidden', `Requires ${permission} for the whole school`);

export const findAsset =
  (permission: Permission) =>
  (data: Dataset, { session }: Context, params: Record<string, string>) =>
    assetFor(data, session, params.assetId, permission);

/* ------------------------------------------------------------ What was named */

/** A campus this person may use, and a room of it that is open. An asset may stay where it is. */
export function placeProblems(
  data: Dataset,
  { session }: Context,
  permission: Permission,
  to: AssetPlaceRow,
  keep?: AssetPlaceRow,
): Fields {
  const campus = data.campuses.find((row) => row.id === to.campusId);
  const stays = keep?.campusId === to.campusId;
  const reached =
    campus &&
    reachesCampus(session, 'assets.view', campus.id) &&
    reachesCampus(session, permission, campus.id);
  if (!reached || (campus.status !== 'active' && !stays)) return { campusId: 'unknown' };
  if (to.roomId === null) return {};
  const room = data.rooms.find((row) => row.id === to.roomId && row.campusId === campus.id);
  const sameRoom = stays && keep?.roomId === to.roomId;
  return room && (room.status === 'active' || sameRoom) ? {} : { roomId: 'unknown' };
}

export const categoryProblems = (data: Dataset, id: string, keep?: string): Fields =>
  data.assets.categories.some((row) => row.id === id && (row.status === 'active' || id === keep))
    ? {}
    : { categoryId: 'unknown' };

/** Exactly one custodian, of the kind that was chosen, who can be given something today. */
export function custodianProblems(data: Dataset, target: AssetCustodyTarget): Fields {
  if (target.kind === 'department') {
    if (target.custodianId !== null) return { 'custodian.custodianId': 'only_one' };
    return target.department === null ? { 'custodian.department': 'required' } : {};
  }
  if (target.department !== null) return { 'custodian.department': 'only_one' };
  if (target.custodianId === null) return { 'custodian.custodianId': 'required' };
  return custodiansOf(data).some((row) => row.id === target.custodianId)
    ? {}
    : { 'custodian.custodianId': 'unknown' };
}

export function tagProblem(data: Dataset, text: string | null, taken: readonly string[] = []) {
  if (text === null) return undefined;
  const tag = tagOf(text);
  if (!tagPattern.test(tag)) return 'tag_format';
  return taken.includes(tag) || data.assets.records.some((row) => row.tag === tag)
    ? 'duplicate'
    : undefined;
}

const sameWord = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** One maker gives a serial number only once. Two makers may well use the same one. */
export const serialTaken = (
  data: Dataset,
  { serialNumber, manufacturer }: Pick<AssetRow, 'serialNumber' | 'manufacturer'>,
  own?: string,
) =>
  serialNumber.trim() !== '' &&
  data.assets.records.some(
    (row) =>
      row.id !== own &&
      sameWord(row.serialNumber, serialNumber) &&
      sameWord(row.manufacturer, manufacturer),
  );

/* -------------------------------------------------------------------- Telling */

/** Reaches only people whose permission covers the campus where the asset is. */
export function tell(
  data: Dataset,
  title: LocalizedText,
  to: { permission: Permission; campusId: string } | { userId: string },
  target: AppNotification['target'],
) {
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'asset',
    title,
    at: clock.now,
    target,
    to:
      'userId' in to
        ? to
        : {
            permission: to.permission,
            within: { campusId: to.campusId, classId: '', shiftId: '', yearId: '' },
          },
  });
}

/** The general history. An amount never stands in it, only that one was changed. */
export const write = (
  { data, context }: { data: Dataset; context: Context },
  resource: AuditResource,
  { id, name }: { id: string; name: string },
  action: AuditAction,
  { changes, why }: { changes?: AuditChange[]; why?: string } = {},
) =>
  audit(data, context.session, {
    action,
    resource,
    resourceId: id,
    resourceName: plain(name),
    ...(changes ? { changes } : {}),
    ...(why ? { reason: why } : {}),
  });

export const writeAsset = (
  work: { data: Dataset; context: Context },
  row: AssetRow,
  action: AuditAction,
  more?: Parameters<typeof write>[4],
) => write(work, 'asset', { id: row.id, name: row.tag }, action, more);
