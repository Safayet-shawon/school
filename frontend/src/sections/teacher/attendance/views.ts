import type { RegisterQuery } from '@/api/services/teaching';
import { addDays } from '@/shared/school-time';

/** The registers the attendance page opens with. The server prepares exactly the same ones. */
export const registersOf = (today: string): RegisterQuery => ({
  from: today,
  to: today,
  mine: true,
  page: 1,
  pageSize: 50,
});

/** Two weeks back is as far as a missing register still belongs on this page. */
export const missingRegisters = (today: string): RegisterQuery => ({
  from: addDays(today, -14),
  to: addDays(today, -1),
  pending: true,
  page: 1,
  pageSize: 50,
});
