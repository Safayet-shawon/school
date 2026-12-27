'use client';

import { useEffect, useState } from 'react';

/**
 * The school's own time, which the API gave, carried on by the time that has passed here since.
 * The clock of the device is only used as a stopwatch, because it may be wrong.
 */
export function useSchoolNow(now: string, readAt: number) {
  const [passed, setPassed] = useState(0);
  useEffect(() => {
    const tick = () => setPassed(Math.max(0, Date.now() - readAt));
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, [readAt]);
  return Date.parse(now) + passed;
}

/** Whole minutes from now until a time of a school day. Never less than none. */
export const minutesUntil = (now: number, date: string, time: string) =>
  Math.max(0, Math.round((Date.parse(`${date}T${time}:00+06:00`) - now) / 60_000));
