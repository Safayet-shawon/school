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
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}
