// Backup (JSON) and spreadsheet (CSV) export, and strict validation of imported backups.
import { MEALS, SETTINGS_VERSION, type AllData, type CustomFood, type DayMark, type EnergyWhy, type Entry, type OffFood, type Settings, type SyncStore, type Usage, type UserServings } from './db';
import { decimalCommaOf, toLang, type Lang } from './i18n';
import { dataLangOf, foodName, NUTRIENTS, type Food } from './nutrients';
import { MAX_ACTIVITY_KCAL, MAX_WATER_ML, type Activity, type Water } from './activity';
import type { BodyEntry } from './body';
import { padVector, type StoredRecipe } from './recipes';
import { MAX_TEMPLATE_ITEMS, MAX_TEMPLATE_NAME, type MealTemplate, type TemplateItem } from './templates';
import { AMOUNT_MEMORY, type LoggedAmount } from './servings';
import { GOALS, PACES, type Goal } from './targets';
import { MAX_PRICE, MAX_SHOP_ITEMS, type FoodPrice, type ShopItem } from './shopping';
import { CHAIN_IDS } from './stores';
import { normalizeDays, SUPPLEMENT_TIMES, type SupplementTime } from './supplements';
import { energyNeed, normalizeMacroPct, normalizeOverrides, snapPal } from './targets';
import { scale } from './totals';

export const BACKUP_FORMAT = 'iron-log-backup';
export const BACKUP_VERSION = 1;

export interface Backup extends AllData {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
}

/**
 * Trailing unknowns left out (parsing pads them back): a backup without a newer nutrient's value stays
 * readable by an app version from before that nutrient was appended (M52b review).
 */
const trim = (v: (number | null)[], keep = 0): (number | null)[] => {
  let n = v.length;
  while (n > keep && v[n - 1] == null) n--;
  return n === v.length ? v : v.slice(0, n);
};

type Vectors = { snap?: (number | null)[]; per100g?: (number | null)[]; ingredients?: { per100g?: (number | null)[] }[] };

/** A record as it leaves this device, in a backup or a sync: its nutrient vectors trimmed, not below `keep` (M57). */
export function trimmed<T extends object>(record: T, keep = 0): T {
  const r = record as T & Vectors;
  if (!r.snap && !r.per100g) return record;
  const out: T & Vectors = { ...r };
  if (r.snap) out.snap = trim(r.snap, keep);
  if (r.per100g) out.per100g = trim(r.per100g, keep);
  if (r.ingredients) out.ingredients = r.ingredients.map((i) => (i.per100g ? { ...i, per100g: trim(i.per100g, keep) } : i));
  return out;
}

export function makeBackup(data: AllData, now = new Date()): Backup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    ...data,
    entries: data.entries.map((e) => trimmed(e)),
    customFoods: data.customFoods.map((f) => trimmed(f)),
    ...(data.offFoods && { offFoods: data.offFoods.map((f) => trimmed(f)) }),
    recipes: data.recipes.map((r) => trimmed(r)),
  };
}

export class BackupError extends Error {}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isStr = (x: unknown, max = 500): x is string => typeof x === 'string' && x.length <= max;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Room for nutrients a newer version may have appended (nutrients.json only grows at its end). */
const MAX_VECTOR = 128;

/**
 * A nutrient vector: numbers ≥ 0 or null. Shorter ones (an older version's) are padded; from a newer
 * version's longer ones the nutrients this version doesn't know are dropped, not the whole backup or sync (M57).
 */
const isVector = (v: unknown): v is (number | null)[] =>
  Array.isArray(v) && v.length <= MAX_VECTOR && v.every((n) => n === null || (isNum(n) && n >= 0));

function entry(x: unknown): Entry {
  if (
    isObj(x) && isStr(x.id, 100) && isStr(x.date) && DATE.test(x.date) && MEALS.includes(x.meal as never) &&
    isStr(x.foodRef, 200) && isNum(x.grams) && x.grams > 0 && x.grams < 100000 && isNum(x.createdAt)
  ) {
    const e: Entry = { id: x.id, date: x.date, meal: x.meal as Entry['meal'], foodRef: x.foodRef, grams: x.grams, createdAt: x.createdAt };
    if (x.unit !== undefined || x.qty !== undefined) {
      if (!isStr(x.unit, 50) || !isNum(x.qty) || x.qty <= 0) throw new BackupError('entry');
      e.unit = x.unit;
      e.qty = x.qty;
    }
    if (x.snap !== undefined) {
      if (!isVector(x.snap)) throw new BackupError('entry');
      e.snap = padVector(x.snap);
    }
    return e;
  }
  throw new BackupError('entry');
}

function customFood(x: unknown): CustomFood {
  if (
    isObj(x) && isStr(x.ref, 200) && x.ref.startsWith('custom:') && isStr(x.sv) && (x.en === null || isStr(x.en)) &&
    isVector(x.per100g) && isNum(x.createdAt) && isNum(x.updatedAt)
  ) {
    const f: CustomFood = { ref: x.ref, sv: x.sv, en: x.en, per100g: padVector(x.per100g), createdAt: x.createdAt, updatedAt: x.updatedAt };
    if (x.deleted === true) f.deleted = true;
    // A quick entry's food is always hidden (a hand-edited backup can't show it in the library).
    if (x.quick === true) {
      f.quick = true;
      f.deleted = true;
    }
    if (x.supplement !== undefined) {
      const s = x.supplement;
      if (!isObj(s) || !isStr(s.unit, 30) || !s.unit.trim() || !isNum(s.perDay) || s.perDay < 0 || s.perDay > 100) {
        throw new BackupError('customFood');
      }
      f.supplement = { unit: s.unit, perDay: s.perDay };
      if (s.days !== undefined) {
        const days = s.days;
        if (!Array.isArray(days) || !days.length || days.length > 7 || new Set(days).size !== days.length || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) {
          throw new BackupError('customFood');
        }
        const d = normalizeDays(days as number[]);
        if (d) f.supplement.days = d;
      }
      if (s.time !== undefined) {
        if (!SUPPLEMENT_TIMES.includes(s.time as SupplementTime)) throw new BackupError('customFood');
        f.supplement.time = s.time as SupplementTime;
      }
      if (s.season !== undefined) {
        if (s.season !== 'winter') throw new BackupError('customFood');
        f.supplement.season = 'winter';
      }
    }
    return f;
  }
  throw new BackupError('customFood');
}

function servingList(x: unknown): { name: string; g: number }[] | null {
  if (!Array.isArray(x) || x.length > 50) return null;
  if (!x.every((s) => isObj(s) && isStr(s.name, 50) && s.name.trim() !== '' && isNum(s.g) && s.g > 0 && s.g < 100000)) return null;
  return (x as { name: string; g: number }[]).map(({ name, g }) => ({ name, g }));
}

function offFood(x: unknown): OffFood {
  if (
    isObj(x) && isStr(x.ref, 40) && /^off:\d{8,14}$/.test(x.ref) && isStr(x.sv) && (x.en === null || isStr(x.en)) &&
    isVector(x.per100g) && isNum(x.fetchedAt)
  ) {
    const f: OffFood = { ref: x.ref, sv: x.sv, en: x.en, per100g: padVector(x.per100g), fetchedAt: x.fetchedAt };
    if (isStr(x.terms, 300)) f.terms = x.terms;
    if (x.units !== undefined) {
      const units = servingList(x.units);
      if (!units) throw new BackupError('offFood');
      f.units = units;
    }
    return f;
  }
  throw new BackupError('offFood');
}

function recipe(x: unknown): StoredRecipe {
  const vector = isVector;
  if (
    isObj(x) && isStr(x.ref, 200) && x.ref.startsWith('recipe:') && isStr(x.name) && x.name.trim() !== '' &&
    Array.isArray(x.ingredients) && x.ingredients.length <= 200 && isNum(x.servings) && x.servings >= 1 &&
    x.servings <= 1000 && isNum(x.createdAt) && isNum(x.updatedAt) && vector(x.per100g) &&
    isNum(x.portionG) && x.portionG > 0 && isNum(x.totalG) && x.totalG > 0 &&
    (x.cookedWeightG === undefined || (isNum(x.cookedWeightG) && x.cookedWeightG > 0 && x.cookedWeightG < 100000))
  ) {
    const ingredients = x.ingredients.map((i) => {
      if (!isObj(i) || !isStr(i.foodRef, 200) || !isNum(i.grams) || !(i.grams > 0 && i.grams < 100000)) {
        throw new BackupError('recipe');
      }
      const out: StoredRecipe['ingredients'][number] = { foodRef: i.foodRef, grams: i.grams };
      if (i.per100g !== undefined) {
        if (!isVector(i.per100g)) throw new BackupError('recipe');
        out.per100g = padVector(i.per100g);
      }
      if (isStr(i.unit, 50) && isNum(i.qty) && i.qty > 0) {
        out.unit = i.unit;
        out.qty = i.qty;
      }
      return out;
    });
    const r: StoredRecipe = {
      ref: x.ref, name: x.name, ingredients, servings: x.servings, createdAt: x.createdAt, updatedAt: x.updatedAt,
      per100g: padVector(x.per100g as StoredRecipe['per100g']), portionG: x.portionG, totalG: x.totalG,
    };
    if (x.cookedWeightG !== undefined) r.cookedWeightG = x.cookedWeightG as number;
    if (x.deleted === true) r.deleted = true;
    return r;
  }
  throw new BackupError('recipe');
}

function body(x: unknown): BodyEntry {
  const opt = (v: unknown, lo: number, hi: number) => v === undefined || (isNum(v) && v >= lo && v <= hi);
  if (
    isObj(x) && isStr(x.date) && DATE.test(x.date) && isNum(x.updatedAt) &&
    opt(x.weightKg, 20, 400) && opt(x.bodyFatPct, 2, 75) && opt(x.waistCm, 30, 250)
  ) {
    const b: BodyEntry = { date: x.date, updatedAt: x.updatedAt };
    if (x.weightKg !== undefined) b.weightKg = x.weightKg as number;
    if (x.bodyFatPct !== undefined) b.bodyFatPct = x.bodyFatPct as number;
    if (x.waistCm !== undefined) b.waistCm = x.waistCm as number;
    return b;
  }
  throw new BackupError('body');
}

function activity(x: unknown): Activity {
  if (
    isObj(x) && isStr(x.id, 100) && isStr(x.date) && DATE.test(x.date) &&
    // Any id: a later release may rename or drop activities, and old backups must still restore.
    isStr(x.type, 50) && x.type !== '' &&
    isNum(x.minutes) && x.minutes > 0 && x.minutes <= 1440 && isNum(x.kcal) && x.kcal >= 0 && x.kcal <= MAX_ACTIVITY_KCAL &&
    isNum(x.createdAt)
  ) {
    return { id: x.id, date: x.date, type: x.type as string, minutes: x.minutes, kcal: x.kcal, createdAt: x.createdAt };
  }
  throw new BackupError('activity');
}

function water(x: unknown): Water {
  if (isObj(x) && isStr(x.date) && DATE.test(x.date) && isNum(x.ml) && x.ml >= 0 && x.ml <= MAX_WATER_ML) {
    return { date: x.date, ml: x.ml };
  }
  throw new BackupError('water');
}

/** A logged amount: grams, plus a household measure (both or neither). Undefined if invalid. */
function amount(x: unknown): LoggedAmount | undefined {
  if (!isObj(x) || !isNum(x.grams) || !(x.grams > 0 && x.grams < 100000)) return undefined;
  return isStr(x.unit, 50) && isNum(x.qty) && x.qty > 0 ? { grams: x.grams, unit: x.unit, qty: x.qty } : { grams: x.grams };
}

function template(x: unknown): MealTemplate {
  if (
    isObj(x) && isStr(x.id, 100) && isStr(x.name, MAX_TEMPLATE_NAME) && x.name.trim() !== '' && Array.isArray(x.items) &&
    x.items.length > 0 && x.items.length <= MAX_TEMPLATE_ITEMS && isNum(x.createdAt) && isNum(x.updatedAt)
  ) {
    const items = x.items.map((i): TemplateItem => {
      const a = isObj(i) && isStr(i.foodRef, 200) ? amount(i) : undefined;
      if (!a) throw new BackupError('template');
      return { foodRef: (i as { foodRef: string }).foodRef, ...a };
    });
    return { id: x.id, name: x.name.trim(), items, createdAt: x.createdAt, updatedAt: x.updatedAt };
  }
  throw new BackupError('template');
}

function shopItem(x: unknown): ShopItem {
  if (isObj(x) && isStr(x.id, 100) && isNum(x.updatedAt)) {
    const item: ShopItem = { id: x.id, updatedAt: x.updatedAt };
    if (isStr(x.foodRef, 200) && isNum(x.grams) && x.grams > 0 && x.grams < 1e6) {
      item.foodRef = x.foodRef;
      item.grams = x.grams;
    } else if (isStr(x.text, 200) && x.text.trim() !== '') item.text = x.text.trim();
    else throw new BackupError('shopping');
    if (x.checked === true) item.checked = true;
    if (isNum(x.kr) && x.kr >= 0 && x.kr < MAX_PRICE) item.kr = x.kr;
    return item;
  }
  throw new BackupError('shopping');
}

function price(x: unknown): FoodPrice {
  if (isObj(x) && isStr(x.foodRef, 200) && isNum(x.krPerKg) && x.krPerKg > 0 && x.krPerKg < MAX_PRICE && isNum(x.updatedAt)) {
    return { foodRef: x.foodRef, krPerKg: x.krPerKg, updatedAt: x.updatedAt };
  }
  throw new BackupError('price');
}

function dayMark(x: unknown): DayMark {
  if (isObj(x) && isStr(x.date) && DATE.test(x.date) && isNum(x.updatedAt)) {
    return x.skip === true ? { date: x.date, updatedAt: x.updatedAt, skip: true } : { date: x.date, updatedAt: x.updatedAt };
  }
  throw new BackupError('day');
}

function usage(x: unknown): Usage {
  if (isObj(x) && isStr(x.foodRef, 200) && isNum(x.count) && isNum(x.lastUsed) && isNum(x.lastGrams)) {
    const u: Usage = { foodRef: x.foodRef, count: x.count, lastUsed: x.lastUsed, lastGrams: x.lastGrams };
    if (x.fav === true) u.fav = true;
    if (isStr(x.lastUnit, 50) && isNum(x.lastQty) && x.lastQty > 0) {
      u.lastUnit = x.lastUnit;
      u.lastQty = x.lastQty;
    }
    // Portion memory is a convenience: keep the valid amounts, drop the rest.
    if (Array.isArray(x.amounts)) {
      const list = x.amounts.slice(-AMOUNT_MEMORY).map(amount).filter((a): a is LoggedAmount => !!a);
      if (list.length) u.amounts = list;
    }
    return u;
  }
  throw new BackupError('usage');
}

function servings(x: unknown): UserServings {
  if (
    isObj(x) && isStr(x.foodRef, 200) && Array.isArray(x.servings) && x.servings.length <= 50 &&
    x.servings.every((s) => isObj(s) && isStr(s.name, 50) && s.name.trim() !== '' && isNum(s.g) && s.g > 0 && s.g < 100000)
  ) {
    return { foodRef: x.foodRef, servings: (x.servings as { name: string; g: number }[]).map(({ name, g }) => ({ name, g })) };
  }
  throw new BackupError('servings');
}

function settings(x: unknown): Settings | undefined {
  if (!isObj(x) || !isObj(x.profile)) return undefined;
  const p = x.profile;
  const lang = toLang(x.lang); // also a removed language (M41c)
  if (!lang || (p.sex !== 'female' && p.sex !== 'male') || !isNum(p.kcal)) {
    return undefined; // settings are optional: ignore rather than reject the whole backup
  }
  // Accepts both the old `{ key: min }` and the current `{ key: { min, max } }` shape.
  const overrides = Object.fromEntries(
    Object.entries(normalizeOverrides(x.targetOverrides)).filter(([k]) => NUTRIENTS.some((n) => n.key === k)),
  );
  const profile: Settings['profile'] = { sex: p.sex, kcal: p.kcal };
  const inRange = (v: unknown, lo: number, hi: number) => isNum(v) && v >= lo && v <= hi;
  if (inRange(p.age, 18, 110) && Number.isInteger(p.age)) profile.age = p.age as number;
  if (inRange(p.weightKg, 30, 300)) profile.weightKg = Math.round((p.weightKg as number) * 10) / 10;
  if (inRange(p.heightCm, 120, 230) && Number.isInteger(p.heightCm)) profile.heightCm = p.heightCm as number;
  if (inRange(p.bodyFatPct, 3, 70)) profile.bodyFatPct = Math.round((p.bodyFatPct as number) * 10) / 10;
  // Only the activity levels the UI offers, so the shown level always matches the energy estimate.
  if (inRange(p.pal, 1, 2.5)) profile.pal = snapPal(p.pal as number);
  // Automatic energy only when the data a formula needs survived validation.
  if (p.kcalAuto === true && energyNeed(profile) != null) profile.kcalAuto = true;
  if (['none', 'pregnant1', 'pregnant2', 'pregnant3', 'lactating'].includes(p.status as string)) {
    profile.status = p.status as Settings['profile']['status'];
  }
  if (typeof p.menstruating === 'boolean') profile.menstruating = p.menstruating;
  if (p.kcalTyped === true) profile.kcalTyped = true; // M71
  if (p.standard === true) profile.standard = true; // M65: no profile given yet
  // Imported profiles are already in the current format (activity snapped above).
  const out: Settings = { lang, profile, targetOverrides: overrides, version: SETTINGS_VERSION };
  if (['nnr', 'highProtein', 'lowCarb', 'keto', 'custom'].includes(x.macroPreset as string)) {
    out.macroPreset = x.macroPreset as Settings['macroPreset'];
  }
  const pct = normalizeMacroPct(x.macroPct);
  if (pct) out.macroPct = pct;
  if (out.macroPreset === 'custom' && !pct) out.macroPreset = 'nnr';
  if (x.addBurnedToTarget === true) out.addBurnedToTarget = true;
  if (x.usualOff === true) out.usualOff = true;
  if (x.adaptive === true) out.adaptive = true;
  if (GOALS.includes(x.goal as Goal)) out.goal = x.goal as Goal;
  if (PACES.includes(x.pace as number)) out.pace = x.pace as number;
  if (x.suggestions === true) out.suggestions = true;
  if (x.welcomed === true) out.welcomed = true;
  if (Array.isArray(x.suggestHidden)) {
    const refs = [...new Set((x.suggestHidden as unknown[]).filter((r): r is string => isStr(r, 200)))].slice(-500);
    if (refs.length) out.suggestHidden = refs;
  }
  if (x.whatIfOff === true) out.whatIfOff = true;
  if (x.checkin === true) out.checkin = true;
  if (x.costs === true) out.costs = true;
  if (x.fruit === true) out.fruit = true;
  if (['sweden', 'europe', 'any'].includes(x.fruitReach as string)) out.fruitReach = x.fruitReach as Settings['fruitReach'];
  if (x.adaptiveFollow === true) out.adaptiveFollow = true;
  if (typeof x.followWeek === 'string' && /^\d{4}-W\d{2}$/.test(x.followWeek)) out.followWeek = x.followWeek;
  const fn = x.followNote as { week?: unknown; from?: unknown; to?: unknown } | undefined;
  if (fn && typeof fn.week === 'string' && /^\d{4}-W\d{2}$/.test(fn.week) && inRange(fn.from, 800, 6000) && inRange(fn.to, 800, 6000)) {
    out.followNote = { week: fn.week, from: fn.from as number, to: fn.to as number };
  }
  const ec = energyChange(x.energyChange, inRange);
  if (ec) out.energyChange = ec;
  if (typeof x.checkinSeen === 'string' && /^\d{4}-W\d{2}$/.test(x.checkinSeen)) out.checkinSeen = x.checkinSeen;
  // Known chains only (an empty choice is a choice: no offer links).
  if (Array.isArray(x.chains)) out.chains = CHAIN_IDS.filter((id) => (x.chains as unknown[]).includes(id));
  if (Array.isArray(x.sources)) {
    const src = (['slv', 'usda'] as const).filter((s) => (x.sources as unknown[]).includes(s));
    if (src.length) out.sources = src;
  }
  return out;
}

/** The last energy-target change and why (M41); dropped (not the backup) when anything is off. */
function energyChange(x: unknown, inRange: (v: unknown, lo: number, hi: number) => boolean): Settings['energyChange'] | undefined {
  if (!isObj(x) || !isObj(x.why) || typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return undefined;
  if (!inRange(x.from, 800, 6000) || !inRange(x.to, 800, 6000)) return undefined;
  const w = x.why;
  const goal = (g: unknown) => GOALS.includes(g as Goal);
  const pace = (v: unknown) => inRange(v, 0, 1);
  let why: EnergyWhy;
  if (w.kind === 'week' && inRange(w.expenditure, 800, 8000) && inRange(w.days, 0, 400) && inRange(w.weighIns, 0, 400) && inRange(w.trend, -5, 5) && goal(w.goal) && pace(w.pace) && inRange(w.want, 800, 6000)) {
    why = { kind: 'week', expenditure: w.expenditure as number, days: w.days as number, weighIns: w.weighIns as number, trend: w.trend as number, goal: w.goal as Goal, pace: w.pace as number, want: w.want as number };
    if (w.floored === true) why.floored = true;
    if (inRange(w.intake, 0, 10000)) why.intake = w.intake as number;
    if (inRange(w.skipped, 0, 400) && Number.isInteger(w.skipped)) why.skipped = w.skipped as number;
  } else if (w.kind === 'goal' && goal(w.fromGoal) && pace(w.fromPace) && goal(w.goal) && pace(w.pace)) {
    why = { kind: 'goal', fromGoal: w.fromGoal as Goal, fromPace: w.fromPace as number, goal: w.goal as Goal, pace: w.pace as number };
  } else return undefined;
  const out: NonNullable<Settings['energyChange']> = { date: x.date, from: x.from as number, to: x.to as number, why };
  if (x.seen === true) out.seen = true;
  return out;
}

/** Validators for single records arriving by device-to-device sync: the same rules as a backup. */
export const SYNC_VALIDATORS: Record<SyncStore, (x: unknown) => unknown> = {
  entries: entry,
  customFoods: customFood,
  usage,
  servings,
  offFoods: offFood,
  recipes: recipe,
  body,
  activities: activity,
  water,
  templates: template,
  days: dayMark,
  shopping: shopItem,
  prices: price,
  kv: (x) => {
    const s = settings(x);
    if (!s) throw new BackupError('settings');
    return s;
  },
};

/** Parse and validate a backup file. Throws BackupError on anything unexpected (nothing is imported). */
/** `parsed`: the text already parsed by the caller (review #95: a large backup is parsed once). */
export function parseBackup(text: string, parsed?: unknown): AllData {
  let raw: unknown = parsed;
  if (raw === undefined) {
    try {
      raw = JSON.parse(text);
    } catch {
      throw new BackupError('json');
    }
  }
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT || !isNum(raw.version)) throw new BackupError('format');
  if (raw.version > BACKUP_VERSION) throw new BackupError('version');
  const list = (k: string) => {
    const v = raw[k as keyof typeof raw];
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw new BackupError(k);
    return v;
  };
  return {
    entries: list('entries').map(entry),
    customFoods: list('customFoods').map(customFood),
    usage: list('usage').map(usage),
    servings: list('servings').map(servings),
    offFoods: list('offFoods').map(offFood),
    recipes: list('recipes').map(recipe),
    body: list('body').map(body),
    activities: list('activities').map(activity),
    water: list('water').map(water),
    templates: list('templates').map(template),
    days: list('days').map(dayMark),
    prices: list('prices').map(price),
    // The app keeps lists to MAX_SHOP_ITEMS; only absurd sizes are refused (never silently cut).
    shopping: (() => {
      const items = list('shopping');
      if (items.length > MAX_SHOP_ITEMS * 10) throw new BackupError('shopping');
      return items.map(shopItem);
    })(),
    settings: settings(raw.settings),
  };
}

/**
 * Diary as CSV, one row per entry with all nutrients for the logged amount.
 * Swedish uses ";" and decimal comma (what Excel expects in a Swedish locale).
 */
/** Column labels for the CSV (the app passes translated ones; defaults: Swedish or English). */
export interface CsvLabels {
  date: string;
  meal: string;
  food: string;
  amount: string;
  supplements: string;
  nutrient: (n: (typeof NUTRIENTS)[number]) => string;
}

function defaultLabels(lang: string): CsvLabels {
  const sv = lang === 'sv';
  return {
    date: sv ? 'Datum' : 'Date',
    meal: sv ? 'Måltid' : 'Meal',
    food: sv ? 'Livsmedel' : 'Food',
    amount: sv ? 'Mängd (g)' : 'Amount (g)',
    supplements: sv ? 'Kosttillskott' : 'Supplements',
    nutrient: (n) => n[dataLangOf(lang)],
  };
}

/**
 * The diary as a spreadsheet. Where the language writes decimals with a comma (sv, da, de, fi…)
 * the file uses `;` between columns and `,` in numbers — what Excel expects in those locales.
 */
export function toCsv(
  entries: Entry[],
  foods: Map<string, Food>,
  lang: Lang,
  mealName: (m: string) => string,
  supplementRefs: ReadonlySet<string> = new Set(),
  labels: CsvLabels = defaultLabels(lang),
): string {
  const comma = decimalCommaOf(lang);
  const sep = comma ? ';' : ',';
  const num = (n: number) => {
    const s = String(Math.round(n * 1000) / 1000);
    return comma ? s.replace('.', ',') : s;
  };
  const head = [labels.date, labels.meal, labels.food, labels.amount, ...NUTRIENTS.map((n) => `${labels.nutrient(n)} (${n.unit})`)];
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date) || MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal) || a.createdAt - b.createdAt)
    .map((e) => {
      const f = foods.get(e.foodRef);
      const v = e.snap ?? f?.per100g; // as logged, for recipes
      const amounts = v ? scale(v, e.grams).map((x, i) => (v[i] == null ? '' : num(x))) : NUTRIENTS.map(() => '');
      const meal = supplementRefs.has(e.foodRef) ? labels.supplements : mealName(e.meal);
      return [e.date, meal, f ? foodName(f, lang) : e.foodRef, num(e.grams), ...amounts];
    });
  const BOM = '﻿'; // so Excel opens UTF-8 (å, ä, ö) correctly
  return BOM + [head, ...rows].map((r) => r.map((c) => cell(c, sep)).join(sep)).join('\r\n') + '\r\n';
}

function cell(v: string, sep: string): string {
  // Neutralise spreadsheet formulas (CSV injection), e.g. a food named "=HYPERLINK(...)".
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d/.test(v) ? `'${v}` : v;
  return safe.includes(sep) || safe.includes('"') || safe.includes('\n') ? `"${safe.replace(/"/g, '""')}"` : safe;
}
