/**
 * Demo-only state. These cookies name a fictional account, a sample school and a
 * network condition. They hold no credential and grant nothing in a live system.
 */
export const demoCookies = {
  account: 'zs_demo_account',
  tenant: 'zs_demo_tenant',
  network: 'zs_demo_network',
  /** Set by the server. Names this browser's own copy of the synthetic records. */
  data: 'zs_demo_data',
} as const;

/** The records of one browser last as long as this, counted from its first page. */
export const ownerCookieSeconds = 2_592_000;

/** The form of an ID the server gives out. Anything else names nobody's records. */
export const isOwnerId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);

export const newOwnerId = () => crypto.randomUUID().replaceAll('-', '');

/** A cookie can hold anything. One that cannot be decoded counts as not there. */
export function decodeCookie(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

export const networkConditions = ['normal', 'slow', 'failing', 'empty'] as const;
export type NetworkCondition = (typeof networkConditions)[number];

export function setDemoCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=604800; samesite=lax`;
}

export function clearDemoCookie(name: string) {
  document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
}

export function readDemoCookie(name: string): string | undefined {
  const match = document.cookie.split('; ').find((entry) => entry.startsWith(`${name}=`));
  return match ? decodeCookie(match.slice(name.length + 1)) : undefined;
}
