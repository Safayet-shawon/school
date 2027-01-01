import type { Permission, Session } from '@/api/types';
import { scopesOf } from '../access/permissions';

/**
 * Assets belong to a campus and not to a shift, a class or a subject. So a permission for assets
 * reaches the whole school or some campuses. Any other scope reaches no asset at all.
 */
export const reachesCampus = (session: Session, permission: Permission, campusId: string) =>
  scopesOf(session, permission).some(
    (scope) =>
      scope.kind === 'institution' || (scope.kind === 'campus' && scope.campusId === campusId),
  );

/** Whether the permission reaches any asset. */
export const reachesAssets = (session: Session, permission: Permission) =>
  scopesOf(session, permission).some(
    (scope) => scope.kind === 'institution' || scope.kind === 'campus',
  );
