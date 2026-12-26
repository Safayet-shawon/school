let current: string | null = null;

/**
 * The institution and person the open screen was drawn for. Every request names
 * it, so a change made in another tab is noticed instead of mixing two schools
 * or two people. It is a safety check, never a way to choose a tenant.
 */
export const expectedContext = () => current;

export function expectContext(context: string) {
  current = context;
  return () => {
    if (current === context) current = null;
  };
}
