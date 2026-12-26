// The activity sheet's shortcuts and edits (M60). Loaded with the sheet, not at start.
import { burnedKcal, DEFAULT_WEIGHT_KG, type Activity } from './activity';

/** The latest activity of each kind, newest first: a regular session is two taps. */
export function recentKinds(list: Activity[], known: (type: string) => boolean, max = 3): Activity[] {
  const byType = new Map<string, Activity>();
  for (const a of [...list].sort((x, y) => y.date.localeCompare(x.date) || y.createdAt - x.createdAt))
    if (known(a.type) && !byType.has(a.type)) byType.set(a.type, a);
  return [...byType.values()].slice(0, max);
}

/**
 * Energy of a changed activity. Nothing changed: as logged, also if the weight has changed since.
 * A kind this release doesn't know (`met` undefined): what was logged, by time.
 */
export function changedKcal(was: Activity, type: string, met: number | undefined, minutes: number, weightKg = DEFAULT_WEIGHT_KG): number {
  if (type === was.type && minutes === was.minutes) return was.kcal;
  return met == null ? Math.round((was.kcal * minutes) / was.minutes) : burnedKcal(met, weightKg, minutes);
}
