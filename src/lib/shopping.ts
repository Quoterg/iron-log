// Shopping list (M28): what to buy for saved meals, recipes and planned days, summed per food,
// rounded to shop-friendly amounts and grouped by store section. Pure helpers; the sheet
// (components/ShoppingSheet.tsx) loads and saves. Loaded on demand.
import type { Serving } from './nutrients';
import type { StoredRecipe } from './recipes';

export interface ShopItem {
  id: string;
  /** A food to buy (amount in grams), or… */
  foodRef?: string;
  grams?: number;
  /** …a free-text item ("tandkräm"). */
  text?: string;
  checked?: boolean;
  /** What this line costs, when the user typed it (own items; a food's price is its FoodPrice). */
  kr?: number;
  updatedAt: number;
}

/** What the user pays for a food, normalised to kr per kg (from the shelf's comparison price). */
export interface FoodPrice {
  foodRef: string;
  krPerKg: number;
  updatedAt: number;
}

export type PriceUnit = 'kg' | 'l' | 'st';

/** Prices above this (kr, or kr per kg) are refused as typos — in the editor and in backups/sync. */
export const MAX_PRICE = 1e5;

/** Grams in one dl of a food: its "dl" measure, else half its "glas" (2 dl); 0 if neither. */
export function gramsPerDl(units: Serving[]): number {
  return units.find((u) => u.name === 'dl')?.g ?? (units.find((u) => u.name === 'glas')?.g ?? 0) / 2;
}

/**
 * The shelf's comparison price ("jämförpris") as kr per kg: kr/l via the food's density (its dl or
 * glas measure; 1 kg per litre if neither is known), kr/st via its "st" measure. Null when the unit
 * can't be converted for this food.
 */
export function krPerKg(kr: number, unit: PriceUnit, units: Serving[] = [], factor = 1): number | null {
  if (!(kr > 0 && kr < MAX_PRICE)) return null;
  let gramsPerUnit: number;
  // Stored per gram as eaten, which the costs multiply by: a kilo of dry pasta is 2.5 kg on the plate (M58).
  if (unit === 'kg') gramsPerUnit = 1000 / factor;
  else if (unit === 'l') gramsPerUnit = gramsPerDl(units) * 10 || 1000;
  else gramsPerUnit = units.find((u) => u.name === 'st')?.g ?? 0;
  const digits = factor === 1 ? 100 : 10_000; // small numbers, shown divided by the factor again
  return gramsPerUnit ? Math.round((kr / gramsPerUnit) * 1000 * digits) / digits : null;
}

/** A line's cost; `typical` when it comes from the typical-price table (M33), not the user's price. */
export interface LineCost {
  kr: number;
  estimated: boolean;
  typical?: boolean;
}

/**
 * A line's cost (unrounded: round only for display, so totals don't drift): typed for the line, else
 * estimated from the food's price and the amount on the list, else from its typical price (when the
 * user turned food costs on).
 */
export function lineCost(i: ShopItem, prices: Map<string, FoodPrice>, typical?: Map<string, number>): LineCost | null {
  if (i.kr != null) return { kr: i.kr, estimated: false };
  if (!i.foodRef || !i.grams) return null;
  const p = prices.get(i.foodRef);
  if (p) return { kr: (p.krPerKg * i.grams) / 1000, estimated: true };
  const t = typical?.get(i.foodRef);
  return t ? { kr: (t * i.grams) / 1000, estimated: true, typical: true } : null;
}

export interface Costed {
  item: ShopItem;
  cost: LineCost | null;
  /** Share of the list's total (0–1). */
  share: number;
}

/**
 * Every line's cost (computed once), the total (and how much of it is typical prices) and how many
 * lines have no price yet; `ranked` is the lines by cost, most expensive first (unpriced last).
 */
export function costList(
  items: ShopItem[],
  prices: Map<string, FoodPrice>,
  typical?: Map<string, number>,
): { total: number; typicalKr: number; missing: number; ranked: Costed[] } {
  const costed = items.map((item) => ({ item, cost: lineCost(item, prices, typical), share: 0 }));
  let total = 0;
  let typicalKr = 0;
  let missing = 0;
  for (const c of costed) {
    if (!c.cost) missing++;
    else {
      total += c.cost.kr;
      if (c.cost.typical) typicalKr += c.cost.kr;
    }
  }
  for (const c of costed) c.share = c.cost && total ? c.cost.kr / total : 0;
  costed.sort((a, b) => (b.cost?.kr ?? -1) - (a.cost?.kr ?? -1));
  return { total, typicalKr, missing, ranked: costed };
}

export const MAX_SHOP_ITEMS = 300;

/**
 * Foods with amounts; recipes are replaced by their ingredients, scaled to the amount used. One level
 * is enough: a recipe can't contain a recipe (the ingredient search excludes them).
 */
export function expand(items: { foodRef: string; grams: number }[], recipes: Map<string, StoredRecipe>): { foodRef: string; grams: number }[] {
  return items.flatMap((i) => {
    const r = i.foodRef.startsWith('recipe:') ? recipes.get(i.foodRef) : undefined;
    if (!r || !(r.totalG > 0)) return [i];
    const share = i.grams / r.totalG;
    return r.ingredients.map((ing) => ({ foodRef: ing.foodRef, grams: ing.grams * share }));
  });
}

/** What makes two foods the same thing to buy (M58), and what a gram eaten weighs as bought. */
export interface Buyable {
  key: string;
  factor: number;
}

/**
 * Add foods to the list: summed into the not-yet-ticked item of the same thing to buy (boiled and raw
 * egg are both "Ägg"), else new items. Returns the items to save (changed or new).
 */
export function addTo(
  list: ShopItem[],
  add: { foodRef: string; grams: number }[],
  now: number,
  newId: () => string,
  buyable: (ref: string) => Buyable = (ref) => ({ key: ref, factor: 1 }),
): ShopItem[] {
  const open = new Map(list.filter((x) => x.foodRef && !x.checked).map((x) => [buyable(x.foodRef!).key, { ...x }]));
  const changed = new Map<string, ShopItem>();
  for (const a of add) {
    if (!(a.grams > 0)) continue;
    const b = buyable(a.foodRef);
    const cur = open.get(b.key) ?? { id: newId(), foodRef: a.foodRef, grams: 0, updatedAt: now };
    // In the line's own grams: 100 g raw rice on a line of cooked rice is 250 g cooked.
    const g = (a.grams * b.factor) / buyable(cur.foodRef!).factor;
    cur.grams = Math.round(((cur.grams ?? 0) + g) * 10) / 10;
    cur.updatedAt = now;
    open.set(b.key, cur);
    changed.set(cur.id, cur);
  }
  return [...changed.values()];
}

export type Section = 'produce' | 'dairy' | 'meat' | 'bread' | 'dry' | 'frozen' | 'other';
export const SECTIONS: Section[] = ['produce', 'bread', 'dairy', 'meat', 'dry', 'frozen', 'other'];

// By name, Swedish and English (the databases' names). First match wins: frozen before the rest,
// meat before dry ("Nötfärs" vs. "Nötter").
const RULES: [Section, RegExp][] = [
  ['frozen', /frysvara|fryst|frozen/i],
  // Nut butters and cooking coconut milk are pantry goods, not dairy ("…smör", "…mjölk", "butter").
  ['dry', /jordnötssmör|nötsmör|mandelsmör|kokosmjölk|peanut butter|nut butter|almond butter|coconut milk/i],
  ['meat', /kött|nöt(kött|färs|stek)|fläsk|gris|kyckling|kalkon|lamm|korv|skinka|bacon|färs|fisk|lax|torsk|sill|räk|tonfisk|makrill|beef|pork|chicken|turkey|lamb|sausage|\bham\b|fish|salmon|cod\b|tuna|shrimp/i],
  ['dairy', /mjölk|yoghurt|(^|\s)ost|ost(\s|,|$)|smör(?!gås)|grädde|kvarg|keso|kesella|skyr|fil(mjölk)?\b|ägg|milk|yogh?urt|cheese|butter|cream|\beggs?\b/i],
  ['produce', /frukt|grönsak|äpple|päron|banan|apelsin|citron|lime|bär|jordgubb|hallon|blåbär|tomat|gurka|sallad|morot|lök|potatis|paprika|broccoli|kål|spenat|svamp|avokado|druv|melon|kiwi|vitlök|apple|pear|banana|orange|lemon|berr|tomato|cucumber|lettuce|carrot|onion|potato|pepper|cabbage|spinach|mushroom|avocado|grape/i],
  ['bread', /bröd|knäcke|havre|gryn|flingor|müsli|(^|\s)ris\b|pasta|spaghetti|spagetti|makaron|mjöl|bulgur|couscous|quinoa|tortilla|bread|\boats?\b|\brice\b|flour|cereal/i],
  ['dry', /bön|lins|kikärt|nötter|mandel|frö|socker|olja|vinäger|krydd|salt\b|honung|sylt|kaffe|kakao|bean|lentil|chickpea|\bnuts?\b|almond|seed|sugar|\boil\b|vinegar|spice|honey|jam\b|coffee|cocoa/i],
];

export function sectionOf(name: string): Section {
  return RULES.find(([, re]) => re.test(name))?.[0] ?? 'other';
}

/**
 * A shop-friendly amount: whole pieces if the food has "st"; litres/decilitres for liquids (a "dl" or
 * "glas" (2 dl) measure weighing 95–115 g per dl, like milk, juice or yoghurt — not oats, flour or
 * sugar, which are bought by weight); else rounded grams, as bought (`factor`, M58).
 */
export function shopAmount(eaten: number, units: Serving[] = [], factor = 1): { qty: number; unit: 'st' | 'l' | 'dl' | 'g' | 'kg' } {
  const st = units.find((u) => u.name === 'st');
  if (st && st.g > 0) return { qty: Math.max(1, Math.ceil(eaten / st.g - 0.05)), unit: 'st' };
  const grams = eaten * factor;
  // Something bought in another form (ground coffee for the cup) goes by weight, not by the drink's measure.
  const dl = factor === 1 ? gramsPerDl(units) : 0;
  if (dl >= 95 && dl <= 115) {
    const dls = grams / dl;
    return dls >= 10 ? { qty: Math.ceil(dls / 2.5) / 4, unit: 'l' } : { qty: Math.ceil(dls - 0.05), unit: 'dl' };
  }
  if (grams >= 1000) return { qty: Math.ceil(grams / 100) / 10, unit: 'kg' };
  return { qty: grams < 100 ? Math.ceil(grams / 10) * 10 : Math.ceil(grams / 50) * 50, unit: 'g' };
}

/** The other way: an amount typed on the list, in the unit it is shown in, as the line's grams. */
export function gramsOf(qty: number, unit: ReturnType<typeof shopAmount>['unit'], units: Serving[] = [], factor = 1): number {
  if (unit === 'st') return qty * (units.find((u) => u.name === 'st')?.g ?? 0);
  const per = unit === 'kg' ? 1000 : unit === 'l' ? gramsPerDl(units) * 10 : unit === 'dl' ? gramsPerDl(units) : 1;
  return (qty * per) / factor;
}

/** A first amount for a food picked by name: one piece, one litre of a drink, else half a kilo. */
export function defaultGrams(units: Serving[], factor = 1): number {
  const st = units.find((u) => u.name === 'st');
  if (st) return st.g;
  const dl = factor === 1 ? gramsPerDl(units) : 0;
  return (dl >= 95 && dl <= 115 ? dl * 10 : 500) / factor;
}

/** The list as plain text for sharing: one section per heading, ticked items left out. */
export function toText(title: string, groups: { title: string; lines: string[] }[]): string {
  return [title, ...groups.filter((g) => g.lines.length).map((g) => `\n${g.title}\n${g.lines.map((l) => `- ${l}`).join('\n')}`)].join('\n');
}
