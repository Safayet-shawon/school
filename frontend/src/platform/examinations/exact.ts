/**
 * Exact fractions. A mark such as 0.1 has no exact form as a computer number, so sums of marks
 * can end just below or above a grade. Fractions of whole numbers never do.
 */
export interface Exact {
  readonly top: bigint;
  /** Always above zero. */
  readonly bottom: bigint;
}

const scale = 10_000;

/** Reads a number of a policy or a mark. They never have more than four decimals. */
export const exact = (value: number): Exact => ({
  top: BigInt(Math.round(value * scale)),
  bottom: BigInt(scale),
});

export const zero = exact(0);

export const add = (a: Exact, b: Exact): Exact => ({
  top: a.top * b.bottom + b.top * a.bottom,
  bottom: a.bottom * b.bottom,
});

export const minus = (a: Exact, b: Exact) => add(a, { top: -b.top, bottom: b.bottom });

export const times = (a: Exact, b: Exact): Exact => ({
  top: a.top * b.top,
  bottom: a.bottom * b.bottom,
});

export function over(a: Exact, b: Exact): Exact {
  if (b.top <= 0n) throw new RangeError('Only divided by what is above zero');
  return { top: a.top * b.bottom, bottom: a.bottom * b.top };
}

/** Below zero, zero, or above zero, as in sorting. */
export const compare = (a: Exact, b: Exact) => {
  const difference = a.top * b.bottom - b.top * a.bottom;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
};

export const sum = (values: readonly Exact[]) => values.reduce(add, zero);

export type Rounding = 'down' | 'half_up';

/** Only at the very end, and only for values that are not below zero. */
export function rounded(value: Exact, decimals: number, how: Rounding): number {
  const factor = 10n ** BigInt(decimals);
  const top = value.top * factor;
  const whole =
    how === 'down' ? top / value.bottom : (top * 2n + value.bottom) / (value.bottom * 2n);
  return Number(whole) / Number(factor);
}
