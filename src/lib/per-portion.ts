// A label may state nutrition per portion instead of per 100 g (M55). Foods are always stored per 100 g;
// the editor shows and takes values for either.
import type { NutrientVector } from './nutrients';

const digits = (x: number, n: number) => (x === 0 ? 0 : Number(x.toPrecision(n)));

/** A value for `from` grams as it is for `to` grams, for showing: one digit fewer than is stored, so 100 per 30 g comes back as 100, not 99.9999. */
export const shown = (v: number, from: number, to: number): number => (from === to ? v : digits((v * to) / from, 5));

/** A value as typed (null: emptied) and the grams it was typed for. */
export interface Typed {
  v: number | null;
  g: number;
}

/** The values to store, per 100 g. What wasn't touched keeps the stored value exactly, however often the basis was switched. */
export function toPer100g(keys: string[], typed: Record<string, Typed>, stored?: NutrientVector): NutrientVector {
  return keys.map((k, i) => {
    const t = typed[k];
    if (!t) return stored?.[i] ?? null;
    return t.v == null || t.g === 100 ? t.v : digits((t.v * 100) / t.g, 6); // as recipes are rounded
  });
}
