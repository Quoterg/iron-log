// The foods the start needs, kept in localStorage by snapshot.ts (M79): naming today's foods then
// doesn't wait for the worker to load and parse the whole food database.
import type { Food } from './nutrients';

export const FOODS_KEY = 'iron-log-start-foods';

/** This build, by its entry script: new food data comes with a new build, so an old copy is never used. */
export const build = (): string => document.querySelector('script[type=module]')?.getAttribute('src') ?? '';

export function startFoods(): Food[] {
  try {
    const kept = JSON.parse(localStorage.getItem(FOODS_KEY) ?? 'null') as { v: string; foods: Food[] } | null;
    return kept?.v === build() && Array.isArray(kept.foods) ? kept.foods : [];
  } catch {
    return []; // blocked or damaged: the worker has them
  }
}
