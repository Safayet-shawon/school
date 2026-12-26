import { DoorClosed, Flag, PartyPopper, PencilRuler, Sun, type LucideIcon } from 'lucide-react';
import type { EventCategory } from '@/api/types';

/** Each kind of date has an icon as well as a colour, so neither has to be told apart alone. */
export const eventLooks: Record<EventCategory, { icon: LucideIcon; className: string }> = {
  event: { icon: PartyPopper, className: 'bg-primary-soft text-primary' },
  holiday: { icon: Sun, className: 'bg-success-soft text-success' },
  closure: { icon: DoorClosed, className: 'bg-danger-soft text-danger' },
  examination: { icon: PencilRuler, className: 'bg-warning-soft text-warning' },
  important_date: { icon: Flag, className: 'bg-sunken text-ink' },
};

export const eventCategories = Object.keys(eventLooks) as EventCategory[];

/** Six weeks at most: the whole month, filled up to full weeks. */
export function monthDays(month: string, weekStartsOn: number): string[] {
  const first = new Date(`${month}-01T12:00:00Z`);
  const lead = (first.getUTCDay() - weekStartsOn + 7) % 7;
  const length = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, index) => {
    const day = new Date(first);
    day.setUTCDate(1 - lead + index);
    return day.toISOString().slice(0, 10);
  });
}

export function shiftMonth(month: string, by: number) {
  const day = new Date(`${month}-01T12:00:00Z`);
  day.setUTCMonth(day.getUTCMonth() + by);
  return day.toISOString().slice(0, 7);
}

/** The dates a month view needs, asked for in one page. */
export const monthQuery = (month: string, weekStartsOn: number) => {
  const days = monthDays(month, weekStartsOn);
  return { page: 1, pageSize: 100, from: days[0], to: days.at(-1) };
};
