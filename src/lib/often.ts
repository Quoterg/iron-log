// "Ofta till middag" (M75): the foods the user usually logs at one meal, for the top of the search.
// Pure; from the last four weeks of entries, loaded with the search (never up front).
import type { Entry, Meal } from './db';
import { usualAmount, type LoggedAmount } from './servings';

export const OFTEN_DAYS = 28;
const HALF_LIFE = 10; // days: last week weighs more than three weeks ago
const MIN_DAYS = 2; // once is not a habit
const MAX = 8;

const dayNo = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;
/** 1970-01-01 was a Thursday. */
const isWeekend = (n: number) => (n + 3) % 7 >= 5;

export interface OftenFood {
  ref: string;
  amount: LoggedAmount;
}

/**
 * The foods logged at `meal` on at least two earlier days, the most habitual first: recent days
 * weigh more, and so do days of the same kind (weekday or weekend) as `date`. Each at the amount
 * usual for that meal. `skip` leaves out foods already logged there today, supplements and quick entries.
 */
export function oftenAt(entries: Entry[], meal: Meal, date: string, skip: (ref: string) => boolean): OftenFood[] {
  const today = dayNo(date);
  const byRef = new Map<string, { days: Map<number, number>; amounts: { at: number; a: LoggedAmount }[] }>();
  for (const e of entries) {
    const n = dayNo(e.date);
    if (e.meal !== meal || n >= today || skip(e.foodRef)) continue;
    let r = byRef.get(e.foodRef);
    if (!r) byRef.set(e.foodRef, (r = { days: new Map(), amounts: [] }));
    r.days.set(n, 0.5 ** ((today - n) / HALF_LIFE) * (isWeekend(n) === isWeekend(today) ? 1.5 : 1));
    r.amounts.push({ at: e.createdAt, a: e.unit && e.qty ? { grams: e.grams, unit: e.unit, qty: e.qty } : { grams: e.grams } });
  }
  return [...byRef]
    .filter(([, r]) => r.days.size >= MIN_DAYS)
    .map(([ref, r]) => {
      const amounts = r.amounts.sort((a, b) => a.at - b.at).map((x) => x.a);
      const last = amounts[amounts.length - 1];
      const amount = usualAmount({ foodRef: ref, count: amounts.length, lastUsed: 1, lastGrams: last.grams, lastUnit: last.unit, lastQty: last.qty, amounts });
      return { ref, amount, score: [...r.days.values()].reduce((s, w) => s + w, 0) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX)
    .map(({ ref, amount }) => ({ ref, amount }));
}

/**
 * Something to pick from before anything has been logged: ordinary foods per meal (Livsmedelsverket
 * refs, all in data/popular.txt; a unit test checks they exist).
 */
export const STARTERS: Record<Meal, string[]> = {
  breakfast: ['slv:702', 'slv:150', 'slv:124', 'slv:209', 'slv:96', 'slv:2205', 'slv:553', 'slv:1957'],
  lunch: ['slv:1170', 'slv:2513', 'slv:846', 'slv:4458', 'slv:1119', 'slv:325', 'slv:364', 'slv:339'],
  dinner: ['slv:1170', 'slv:2513', 'slv:846', 'slv:4458', 'slv:1119', 'slv:325', 'slv:289', 'slv:351'],
  snack: ['slv:553', 'slv:588', 'slv:551', 'slv:3243', 'slv:1957', 'slv:171', 'slv:555', 'slv:1559'],
};
