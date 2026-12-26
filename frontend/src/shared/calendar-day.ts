/** Whether a value is a date written as 2026-11-30 that exists in the calendar. */
export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  // JavaScript reads 31 November as 1 December, so the day must also come back unchanged.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}
