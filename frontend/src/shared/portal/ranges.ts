import type { DayRange } from '@/api/services/planning';
import { datesOf } from '@/shared/academic-planning/dates';
import { periodOf } from '@/shared/attendance/period';
import { addDays } from '@/shared/school-time';

/** The server and the browser ask for exactly the same days, so a prepared answer is found. */
export const firstRanges = {
  /** Today and enough days after it to find the next lesson, also over a weekend. */
  nextLessons: (today: string): DayRange => ({ from: today, to: addDays(today, 7) }),
  week: (today: string, weekStartsOn: number): DayRange => datesOf('week', today, weekStartsOn),
  month: (today: string): DayRange => periodOf('month', today, 0),
  /** What the start page counts attendance over. */
  lately: (today: string): DayRange => ({ from: addDays(today, -29), to: today }),
  /** This school year and the start of the next, in one answer. */
  year: (today: string): DayRange => {
    const from = `${today.slice(0, 4)}-01-01`;
    return { from, to: addDays(from, 399) };
  },
  ahead: (today: string): DayRange => ({ from: today, to: addDays(today, 60) }),
};
