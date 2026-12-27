import { fmt, t } from './i18n';
import { NUTRIENTS, type NutrientVector } from './nutrients';

/** Scale a per-100 g vector to an amount in grams. */
export function scale(per100g: NutrientVector, grams: number): number[] {
  const f = grams / 100;
  return per100g.map((v) => (v ?? 0) * f);
}

/** Sum nutrient vectors (missing values count as 0). */
export function sum(vectors: number[][]): number[] {
  const out = new Array<number>(NUTRIENTS.length).fill(0);
  for (const v of vectors) for (let i = 0; i < out.length; i++) out[i] += v[i] ?? 0;
  return out;
}

/** Energy (kcal) estimated from macros with Atwater factors, incl. 2 kcal/g fibre (EU labelling). */
export function estimateKcal(protein: number, carbs: number, fat: number, fibre = 0, alcohol = 0): number {
  return Math.round(protein * 4 + carbs * 4 + fat * 9 + fibre * 2 + alcohol * 7);
}

export interface MacroSplit {
  protein: number;
  carbs: number;
  fat: number;
  alcohol: number;
}

/**
 * Share of energy (0–1) from each macronutrient, using Atwater factors. Given the total energy, shares
 * are of it when the macros explain clearly less (quick entries without macros, M47); otherwise of the
 * macros' own sum, so ordinary foods add up to 100 %. The 10 % margin covers fibre and rounding; at
 * the boundary the shares step a little (accepted: it only matters for energy of unknown kind).
 */
export function energySplit(protein: number, carbs: number, fat: number, alcohol: number, kcal = 0): MacroSplit {
  const p = protein * 4, c = carbs * 4, f = fat * 9, a = alcohol * 7;
  const sum = p + c + f + a;
  const total = kcal > sum * 1.1 ? kcal : sum;
  if (total === 0) return { protein: 0, carbs: 0, fat: 0, alcohol: 0 };
  return { protein: p / total, carbs: c / total, fat: f / total, alcohol: a / total };
}

/**
 * What is left of a day's target (M63), as a number and the words after it (M89): "1 618" "kcal kvar av 2 200",
 * or "120" "kcal över målet på 2 200". From the rounded figures, so eaten and left always add up. A day gone
 * by has nothing left to eat: "under målet".
 */
export function leftText(eaten: number, goal: number, past = false): [number: string, words: string] {
  const r = Math.round(goal) - Math.round(eaten);
  return [fmt(Math.abs(r)), (r < 0 ? t('kcalOver') : past ? t('kcalUnder') : t('kcalLeft')).replace('{goal}', fmt(Math.round(goal)))];
}
