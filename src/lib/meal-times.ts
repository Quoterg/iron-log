// When meals were eaten (M89), from when they were logged: the closest thing the diary knows.
import { isoDate, type Entry, type Meal } from './db';

/** Two meals logged closer than this (minutes) were written down afterwards: neither has a time. */
const APART = 15;

/**
 * The time of each meal of `date` (minutes after midnight): its first food logged on the day itself.
 * Meals added later, copied, or logged together get none, rather than a wrong one.
 */
export function mealTimes(date: string, entries: Entry[]): Partial<Record<Meal, number>> {
  const first = new Map<Meal, number>();
  const late = new Set<Meal>();
  for (const e of entries) {
    const at = new Date(e.createdAt);
    if (isoDate(at) !== date) late.add(e.meal);
    else first.set(e.meal, Math.min(first.get(e.meal) ?? Infinity, at.getHours() * 60 + at.getMinutes()));
  }
  const out: Partial<Record<Meal, number>> = {};
  for (const [meal, m] of first) {
    if (!late.has(meal) && ![...first].some(([other, n]) => other !== meal && Math.abs(n - m) < APART)) out[meal] = m;
  }
  return out;
}

export const clockText = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
