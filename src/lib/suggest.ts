// Gap fixer & swaps (M27, opt-in): foods that help with nutrients the user is short on, and swaps
// for foods they log often. Information within NNR targets, never doses or medical claims.
// Loaded on demand (Nutrients with suggestions on).
import { unusual } from './unusual';
import { NUTRIENT_INDEX, NUTRIENTS, type Food } from './nutrients';
import type { Target } from './targets';

/** A food that could help: its usual portion and how much of the daily gap that portion covers. */
export interface GapFood {
  ref: string;
  portionG: number;
  /** The portion as a measure ("2 st"), when it is one. */
  unit?: string;
  qty?: number;
  /** Share of the gap one portion covers (0–1, capped at 1). */
  covers: number;
  /** The user already eats it. */
  own: boolean;
}

export interface Candidate {
  food: Food;
  portionG: number;
  unit?: string;
  qty?: number;
  own: boolean;
}

/**
 * How well a portion fills a gap (M74): what it gives, tempered by its energy. Per kcal alone, 50 g of
 * spinach (1 mg iron) beat a plate of beans. The same score as in scripts/build-top.mjs.
 */
export function worth(food: Food, i: number, portionG: number): number {
  const v = food.per100g[i] ?? 0;
  const kcal = food.per100g[NUTRIENT_INDEX.kcal] ?? 0;
  return (v * portionG) / ((kcal * portionG) / 100 + 100);
}

/**
 * Up to `limit` foods for a gap of `gap` (amount per day) in nutrient `key`: the user's own foods
 * first, then others; each ranked by `worth`; only foods whose usual portion covers at
 * least 10 % of the gap. Foods in `used` (suggested for a larger gap already) are left out.
 */
export function gapFoods(key: string, gap: number, candidates: Candidate[], limit = 3, opts: Care & { used?: Set<string> } = {}): GapFood[] {
  const i = NUTRIENT_INDEX[key];
  if (!(gap > 0) || i == null) return [];
  const seen = new Set<string>();
  const scored = candidates
    .filter((c) => !opts.used?.has(c.food.ref) && !seen.has(c.food.ref) && seen.add(c.food.ref) && suitable(c.food, opts))
    .map((c) => ({ c, d: worth(c.food, i, c.portionG), amount: ((c.food.per100g[i] ?? 0) * c.portionG) / 100 }))
    .filter((x) => x.amount >= gap * 0.1);
  // The user's own foods first — but only those that help: at least half as good as the best
  // one, or a quarter as good and a third of the gap in their usual portion (M74). A pizza's bit of vitamin A
  // pushes nothing out.
  const best = Math.max(0, ...scored.map((x) => x.d));
  const first = (x: (typeof scored)[number]) => x.c.own && (x.d >= best * 0.5 || (x.d >= best * 0.25 && x.amount >= gap / 3));
  // Few eat liver pâté or blood pudding for their vitamins: such foods come after the rest (M43),
  // unless the user already eats them.
  const odd = (x: (typeof scored)[number]) => !x.c.own && unusual(x.c.food);
  scored.sort((a, b) => Number(first(b)) - Number(first(a)) || Number(odd(a)) - Number(odd(b)) || b.d - a.d);
  return scored.slice(0, limit).map(({ c, amount }) => ({ ref: c.food.ref, portionG: c.portionG, ...(c.unit && c.qty ? { unit: c.unit, qty: c.qty } : {}), covers: Math.min(1, amount / gap), own: c.own }));
}

export { unusual };

/** Life situations with their own advice on food. */
export interface Care {
  pregnant?: boolean;
  lactating?: boolean;
}

/**
 * Never suggested: drinks with alcohol; and by Livsmedelsverket's advice (read 2026-12-26), matched on
 * both names so USDA foods are caught too, also when it is a food the user eats:
 * - pregnant: liver (vitamin A), and smoked or cured fish and mould cheese (listeria);
 * - pregnant or breastfeeding: fish that may be high in dioxin, PCB or mercury (at most 2–3 times a
 *   year). Herring from other waters, farmed trout and small halibut
 *   are fine, but the names rarely say which.
 * Erring on the side of leaving out: nothing is lost by suggesting something else.
 */
const LIVER = /lever|(^|[^o])liver/i; // not "oliver"
const CURED = /(rökt|gravad|rimmad) (lax|makrill|sill|fisk)|smoked (salmon|fish)|(lax|makrill|sill|sik|röding|öring|fisk|ål|salmon|mackerel|fish|trout).*(rökt|gravad|rimmad|smoked|cured)|kaviar|caviar|brie|gorgonzola|camembert|mögelost|kittost|chèvre|taleggio/i;
const POLLUTED = new RegExp(
  [
    'strömming|herring|vildlax|(lax|salmon).*(vild|wild)',
    // Whole words, so "Havsabborre" and "m. lag" are not caught; \b doesn't know å, ä, ö
    // (and lookbehind doesn't exist in Safari before 16.4).
    '(^|[^a-zåäö])(sill|sik|röding|öring|ål|gädda|gös|abborre|lake|hälleflundra|havskatt|marulk|svärdfisk|haj|rocka)(?![a-zåäö])',
    '(^|[^a-z])(eel|pike|pikeperch|zander|perch|burbot|halibut|trout|monkfish|wolffish|swordfish|shark)(?![a-z])',
    'tonfisk(?!.*konserv)|tuna(?!.*canned)',
  ].join('|'),
  'i',
);

export function suitable(food: Food, { pregnant = false, lactating = false }: Care = {}): boolean {
  if ((food.per100g[NUTRIENT_INDEX.alcohol] ?? 0) > 0.5) return false;
  const name = `${food.sv} ${food.en ?? ''}`;
  if (pregnant && (LIVER.test(name) || CURED.test(name))) return false;
  return !((pregnant || lactating) && POLLUTED.test(name));
}

/**
 * Swaps for common Swedish staples (Livsmedelsverket): a food name pattern → a better alternative.
 * Shown only when the alternative is measurably better at the same weight (see swapFor). Patterns and
 * refs checked against public/data/foods.bf05898b.json (Livsmedelsverket's database as fetched for
 * M1); re-check them after a data update (suggest.test.ts covers the rules, not the data).
 */
export const SWAPS: [pattern: RegExp, to: string][] = [
  [/^Bröd vitt(?!.*fullkorn)/, 'slv:213'], // → Bröd fullkorn råg
  [/^Ris (jasmin|långkornigt)( parboiled)? kokt/, 'slv:2517'], // → råris kokt
  [/^Ris (jasmin|långkornigt)( parboiled)? okokt/, 'slv:2478'], // → råris okokt
  [/^Pasta okokt$/, 'slv:848'], // → pasta fullkorn okokt
  [/^Läsk( cola)?$/, 'slv:1949'], // → sodavatten
  [/^Apelsinjuice/, 'slv:551'], // → apelsin
  [/^Kvarg smaksatt m\. socker/, 'slv:3243'], // → kvarg naturell
];

/** Nutrients a swap may be judged on: more is better (has a minimum) or less is better (has a maximum). */
const MORE = ['fibre', 'wholegrain', 'iron', 'folate', 'magnesium', 'potassium', 'calcium', 'vitD'];
const LESS = ['addedSugar', 'satFat', 'salt'];

export interface Change {
  key: string;
  /** Per usual portion: positive = more. */
  delta: number;
}

export interface Swap {
  from: string;
  to: string;
  portionG: number;
  /** The biggest improvements (at most 2), each ≥ 5 % of its target. */
  changes: Change[];
}

/** The swap for a food, if one applies and is better at the same weight; `to` must be loaded. */
export function swapFor(from: Food, to: Food | undefined, portionG: number, targets: Record<string, Target>): Swap | null {
  const rule = SWAPS.find(([p]) => p.test(from.sv));
  if (!rule || !to || rule[1] !== to.ref || from.ref === to.ref) return null;
  const changes: (Change & { weight: number })[] = [];
  for (const key of [...MORE, ...LESS]) {
    const i = NUTRIENT_INDEX[key];
    const a = from.per100g[i];
    const b = to.per100g[i];
    if (a == null || b == null) continue; // unknown in either: no claim
    const delta = ((b - a) * portionG) / 100;
    const t = targets[key];
    const ref = MORE.includes(key) ? t?.min : t?.max;
    if (!ref) continue;
    const better = MORE.includes(key) ? delta > 0 : delta < 0;
    if (better && Math.abs(delta) >= ref * 0.05) changes.push({ key, delta, weight: Math.abs(delta) / ref });
  }
  if (!changes.length) return null;
  changes.sort((x, y) => y.weight - x.weight);
  return { from: from.ref, to: to.ref, portionG, changes: changes.slice(0, 2).map(({ key, delta }) => ({ key, delta })) };
}

/** The targets of the swap alternatives that may be needed, for loading them up front. */
export function swapTargets(foods: Food[]): string[] {
  return [...new Set(foods.flatMap((f) => SWAPS.filter(([p]) => p.test(f.sv)).map(([, to]) => to)))];
}

/** Unit of a nutrient (for display). */
export const unitOf = (key: string) => NUTRIENTS[NUTRIENT_INDEX[key]].unit;
