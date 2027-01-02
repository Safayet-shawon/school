import type { RoleAssignment, RoleId, Session, WorkspaceId } from '@/api/types';
import { workspaceOfRole } from '@/platform/navigation/workspaces';
import type { Dataset } from './types';

/**
 * Which modules a school has open, for everything that is worked out from its records. Whoever
 * reads the records gets the plan along with them, so a right, a role or a recipient cannot be
 * looked up without it. It is kept beside the records and never saved with them.
 */
const plans = new WeakMap<Dataset, () => readonly WorkspaceId[] | undefined>();

/** What Zerosoft26 agreed with the school. Nothing for a school that it does not know. */
export function withPlan(data: Dataset, plan: () => readonly WorkspaceId[] | undefined): Dataset {
  let known: { modules: readonly WorkspaceId[] | undefined } | undefined;
  plans.set(data, () => (known ??= { modules: plan() }).modules);
  return data;
}

/** Part of the plan, and switched on by the school. */
export function openModules(data: Dataset): readonly WorkspaceId[] {
  const plan = plans.get(data)?.();
  const { enabledWorkspaces } = data.settings;
  return plan ? enabledWorkspaces.filter((id) => plan.includes(id)) : enabledWorkspaces;
}

/** A role whose workspace is closed gives nothing. The role itself stays in the records. */
export const roleIsOpen = (data: Dataset, role: RoleId) =>
  openModules(data).includes(workspaceOfRole[role]);

/** The roles of somebody that count now. The session names all of them. */
export const openRoles = (data: Dataset, session: Session): RoleAssignment[] =>
  (session.membership?.assignments ?? []).filter(({ role }) => roleIsOpen(data, role));
