import type { Permission, PlatformPermission, Scope, Session } from '@/api/types';

/**
 * Reads what the backend said this person may do. It decides what to show; it is
 * not security. The backend must authorise every request on its own.
 */
export function scopesOf(session: Session, permission: Permission): Scope[] {
  return (session.membership?.grants ?? [])
    .filter((grant) => grant.permission === permission)
    .map((grant) => grant.scope);
}

/** Holds the permission somewhere, perhaps only for one shift or a few sections. */
export function can(session: Session, permission: Permission): boolean {
  return scopesOf(session, permission).length > 0;
}

/** Holds the permission for the whole institution. */
export function canEverywhere(session: Session, permission: Permission): boolean {
  return scopesOf(session, permission).some((scope) => scope.kind === 'institution');
}

/** Whether the permission reaches a shift, or with "all" the whole institution. */
export function reachesShift(
  session: Session,
  permission: Permission,
  /** A shift ID, or "all". */
  shift: string,
): boolean {
  return scopesOf(session, permission).some(
    (scope) => scope.kind === 'institution' || (scope.kind === 'shift' && scope.shift === shift),
  );
}

/** Zerosoft26 access. It is kept apart: neither side implies anything about the other. */
export function canOnPlatform(session: Session, permission: PlatformPermission): boolean {
  return session.platform?.permissions.includes(permission) ?? false;
}
