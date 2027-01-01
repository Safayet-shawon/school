import { partOf, shareOf } from '../inventory/costing';

/**
 * What one unit of a line of an issue costs, in whole poisha. Counted from the start of the line,
 * so a unit always costs the same, whichever is registered first, and all units together cost
 * exactly what the store handed out. `unit` starts at 1.
 */
export const unitCost = (valueMinor: number, quantity: number, unit: number) =>
  partOf(valueMinor, quantity, unit - 1, 1);

const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const pad = (value: number) => String(value).padStart(2, '0');

/** The same day some months later, or the last day of a shorter month. */
export function addMonths(day: string, months: number) {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const index = year * 12 + month - 1 + months;
  const [nextYear, nextMonth] = [Math.floor(index / 12), (index % 12) + 1];
  return `${nextYear}-${pad(nextMonth)}-${pad(Math.min(date, lastDay(nextYear, nextMonth)))}`;
}

/** Whole months that have passed. The month that is running does not count yet. */
export function monthsBetween(from: string, to: string) {
  if (to <= from) return 0;
  const [a, b] = [from, to].map((day) => day.split('-').map(Number)) as [number[], number[]];
  const months = (b[0]! - a[0]!) * 12 + b[1]! - a[1]!;
  return addMonths(from, months) > to ? months - 1 : months;
}

interface EstimateInput {
  costMinor: number | null;
  acquiredOn: string;
  usefulLifeMonths: number | null;
  residualPercent: number;
  on: string;
}

/**
 * An informational straight-line estimate. Every whole month takes the same share of the cost above
 * the residual value, and the last one takes what rounding left over. It is no tax rule and no
 * entry in the books: the school chooses the life and the residual value of each category itself.
 */
export function estimateOf({
  costMinor,
  acquiredOn,
  usefulLifeMonths,
  residualPercent,
  on,
}: EstimateInput) {
  if (costMinor === null || usefulLifeMonths === null) return null;
  const residualMinor = shareOf(costMinor, residualPercent, 100);
  const monthsUsed = Math.min(usefulLifeMonths, monthsBetween(acquiredOn, on));
  const writtenDownMinor = shareOf(costMinor - residualMinor, monthsUsed, usefulLifeMonths);
  return {
    method: 'straight_line' as const,
    usefulLifeMonths,
    residualPercent,
    residualMinor,
    monthsUsed,
    writtenDownMinor,
    valueMinor: costMinor - writtenDownMinor,
    on,
  };
}
