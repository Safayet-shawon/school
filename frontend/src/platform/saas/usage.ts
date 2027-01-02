import type { PlatformAllowance, PlatformMeter, PlatformUsageKind } from '@/api/types';

export const usageKinds = ['ai', 'sms'] as const satisfies readonly PlatformUsageKind[];

const nearShare = 0.8;

/** What a period of some months contains. The allowance itself is written per month. */
export function allowanceFor(
  kind: PlatformUsageKind,
  allowance: PlatformAllowance,
  months: number,
) {
  const limit = allowance[`${kind}Limit`];
  return {
    included: allowance[`${kind}Included`] * months,
    limit: limit === null ? null : limit * months,
  };
}

export function meterOf(
  kind: PlatformUsageKind,
  used: number,
  allowance: PlatformAllowance,
  months: number,
): PlatformMeter {
  const { included, limit } = allowanceFor(kind, allowance, months);
  const near = (most: number) => used > 0 && used >= most * nearShare;
  const state =
    limit !== null && used >= limit
      ? 'blocked'
      : used > included
        ? 'over'
        : near(included) || (limit !== null && near(limit))
          ? 'near'
          : 'normal';
  return { kind, used, included, limit, overage: Math.max(0, used - included), state };
}

/** Whether so many more units may still be counted. Reaching the limit exactly is allowed. */
export const fitsLimit = ({ used, limit }: Pick<PlatformMeter, 'used' | 'limit'>, units: number) =>
  limit === null || used + units <= limit;
