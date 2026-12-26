import { sessionEvents } from './session-events';

let current: string | null = null;
let version: string | null = null;

/**
 * The institution and person the open screen was drawn for. Every request names
 * it, so a change made in another tab is noticed instead of mixing two schools
 * or two people. It is a safety check, never a way to choose a tenant.
 */
export const expectedContext = () => current;

export function expectContext(context: string, accessVersion: string) {
  current = context;
  version = accessVersion;
  return () => {
    if (current === context) current = null;
  };
}

/**
 * Every answer says which version of the person's access it was decided with. If
 * a role was given, changed or taken away since the screen was drawn, the shell
 * draws it again. The answer itself was already decided with the new rights.
 */
export function noticeAccess(context: string | null, answered: string | null) {
  if (!answered || context !== current || version === null || answered === version) return;
  version = answered;
  sessionEvents.emit('access');
}
