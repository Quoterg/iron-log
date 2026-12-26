// Offal and blood foods: ranked after ordinary ones in suggestions (M43) and in search (M75).
import type { Food } from './nutrients';

/** Swedish names are compounds (Leverpastej, kalvhjärta, Njurpalt, blodbröd) — but not blodapelsin. */
const SV_ODD = /lever|blod(?!apelsin|grape)|njur|hjärta|bräss|\b(mage|tunga|fötter)\b/i;
/** English names as words: "Beef, … liver, raw" — but not kidney beans, hearts of palm, artichoke hearts. */
const EN_ODD = /\b(liver|liverwurst|kidneys?|blood|hearts?)\b/i;
const EN_NOT = /\bbeans?\b|orange|of palm|artichoke|custard-apple/i;
/**
 * Offal and blood foods: rich, but rarely what people want suggested. Livsmedelsverket's foods are
 * judged on their Swedish name (their English one is a loose translation), others on any name.
 */
export function unusual(food: Food): boolean {
  let u = known.get(food);
  if (u === undefined) known.set(food, (u = judge(food)));
  return u;
}

/** Asked for every food each time the index's ranking is updated; a food's names don't change. */
const known = new WeakMap<Food, boolean>();

function judge(food: Food): boolean {
  if (SV_ODD.test(food.sv)) return true;
  if (food.ref.startsWith('slv:')) return false;
  const name = `${food.sv} ${food.en ?? ''}`; // USDA foods have their English name in `sv`
  return EN_ODD.test(name) && !EN_NOT.test(name);
}
