// Finding things in Settings → Mina livsmedel, recept & måltider (M61).
import { normalize } from './search';

/** Fewer than this fit on a screen or two: no filter field in the way. */
export const FILTER_FROM = 9;

/** Whether every word typed is somewhere in the name, whatever the case and accents. */
export function matches(name: string, query: string): boolean {
  const n = normalize(name);
  return normalize(query).split(' ').every((w) => n.includes(w));
}
