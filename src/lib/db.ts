// User data lives on the device, in IndexedDB. Nothing is sent anywhere (device-to-device sync,
// lib/sync.ts, only runs when the user pairs two of their own devices).
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Lang } from './i18n';
import type { Food, Serving } from './nutrients';
import { MAX_WATER_ML, type Activity, type Water } from './activity';
import type { BodyEntry } from './body';
import type { StoredRecipe } from './recipes';
import type { SupplementInfo } from './supplements';
import type { MealTemplate } from './templates';
import type { Goal } from './targets';
import type { FoodPrice, ShopItem } from './shopping';
import type { LoggedAmount } from './servings';
import type { MacroPct, MacroPreset, Profile, TargetOverride } from './targets';

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface Entry {
  id: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  meal: Meal;
  foodRef: string;
  grams: number;
  createdAt: number;
  /** Household measure the user logged with, e.g. 2 × "st" (grams stays the source of truth). */
  unit?: string;
  qty?: number;
  /**
   * Per-100 g values when logged, for foods whose values can change later (recipes): editing a
   * recipe must not rewrite past days.
   */
  snap?: (number | null)[];
}

/** Nutrient values (per 100 g) to use for an entry: its snapshot if any, else the food's current ones. */
export function entryVector(e: Entry, foods: Map<string, Food>): (number | null)[] | undefined {
  return e.snap ?? foods.get(e.foodRef)?.per100g;
}

export interface Settings {
  lang: Lang;
  profile: Profile;
  /** User overrides of target min/max, by nutrient key. */
  targetOverrides: Record<string, TargetOverride>;
  macroPreset?: MacroPreset;
  /** Energy-percent ranges when macroPreset is 'custom'. */
  macroPct?: MacroPct;
  /** Format version of these settings (absent = before 2: NNR-style activity levels). */
  version?: number;
  /** One-time notice: the automatic energy target changed with the new formula. */
  energyNotice?: boolean;
  /** The goal now sets the automatic energy target too (M35 migration): told once, on this device. */
  goalNotice?: boolean;
  /** Food databases to search (default by language: Swedish → Livsmedelsverket; English → both). */
  sources?: ('slv' | 'usda')[];
  /** Add the day's exercise energy to the day's energy target. */
  addBurnedToTarget?: boolean;
  /** Don't suggest "your usual" meals (lib/usual.ts). */
  usualOff?: boolean;
  /** Estimate energy expenditure from weight and intake (lib/adaptive.ts; opt-in). */
  adaptive?: boolean;
  /** Goal and pace (kg/week) for the suggested energy target. */
  goal?: Goal;
  pace?: number;
  /** Follow the adaptive estimate (M35, opt-in): the target moves ≤ 150 kcal toward it once a week. */
  adaptiveFollow?: boolean;
  /** ISO week the follow last ran (synced: once per user, not per device). */
  followWeek?: string;
  /** Its last change that week (also marks the week done; see followDue). */
  followNote?: { week: string; from: number; to: number };
  /** The last automatic change of the energy target and why (M41): shown in the diary that week and in Settings. */
  energyChange?: EnergyChange;
  /** Suggest foods and swaps for nutrients that run short (lib/suggest.ts; opt-in). */
  suggestions?: boolean;
  /** The first-start card (M45) was used or dismissed. */
  welcomed?: boolean;
  /** Foods the user asked not to be suggested again (refs, "Visa inte", M43). */
  suggestHidden?: string[];
  /** Fruit in season for the nutrients that run short (M40, opt-in; lib/fruit.ts). */
  fruit?: boolean;
  /** How far that fruit may come from (default "europe"). */
  fruitReach?: 'sweden' | 'europe' | 'any';
  /** Hide the "what if" preview on the food screen (shown by default). */
  whatIfOff?: boolean;
  /** Weekly check-in on the diary (opt-in, M26). */
  checkin?: boolean;
  /** ISO week ("2026-W41") whose check-in the user has seen (synced: seen on one device, seen on all). */
  checkinSeen?: string;
  /** Food costs (M33/M34, opt-in): typical prices where the user typed none, costs in the diary. */
  costs?: boolean;
  /** Store chains offered as offer links on the shopping list (lib/stores.ts ids; default there). */
  chains?: string[];
}

/**
 * Why the energy target changed (M41), so the app can show the reasoning:
 * - `week`: the weekly follow step — measured expenditure (and what it rests on), the goal, the target
 *   that gives, and whether the step was capped at FOLLOW_STEP or held at the lowest intake;
 * - `goal`: the user changed goal or pace while the target follows the estimate — applied at once.
 */
export type EnergyWhy =
  | {
      kind: 'week'; expenditure: number; days: number; weighIns: number; trend: number; goal: Goal; pace: number; want: number; floored?: boolean;
      /** Average intake of the counted days and logged days left out (M41b; missing in older records). */
      intake?: number; skipped?: number;
    }
  | { kind: 'goal'; fromGoal: Goal; fromPace: number; goal: Goal; pace: number };

export interface EnergyChange {
  /** ISO date of the change. */
  date: string;
  from: number;
  to: number;
  why: EnergyWhy;
  /** Dismissed in the diary (still shown in Settings). */
  seen?: boolean;
}

/**
 * A day marked by hand for the adaptive estimate: complete (everything eaten is logged; always
 * counts) or, with `skip`, incomplete (never counts; M47).
 */
export interface DayMark {
  date: string;
  updatedAt: number;
  skip?: true;
}

/** How a day counts in the adaptive estimate: automatic, or marked by hand. */
export type DayState = 'auto' | 'complete' | 'skip';

/** Current settings format version. */
export const SETTINGS_VERSION = 4; // 4: M65, the untouched default profile became the standard one

/** A food the user created. Deleting only hides it, so past diary entries still resolve. */
export interface CustomFood extends Food {
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
  /** Set for supplements (values per unit, see lib/supplements.ts). */
  supplement?: SupplementInfo;
  /**
   * A quick entry's food (M47): energy and macros for one portion (stored as 100 g), always `deleted`
   * so it never shows in search or the library, while its diary entries keep their name.
   */
  quick?: true;
}

/** How the user uses a food: drives "recent", favourites and search ranking. */
export interface Usage {
  foodRef: string;
  count: number;
  lastUsed: number;
  lastGrams: number;
  lastUnit?: string;
  lastQty?: number;
  fav?: boolean;
  /** The last few amounts logged (newest last): the amount picker opens at the usual one. */
  amounts?: LoggedAmount[];
}

/** A product from Open Food Facts, cached after the first lookup (works offline afterwards). */
export interface OffFood extends Food {
  fetchedAt: number;
}

/** The user's own measures for a food ("min skål" = 300 g). */
export interface UserServings {
  foodRef: string;
  servings: Serving[];
}

export interface Schema extends DBSchema {
  entries: { key: string; value: Entry; indexes: { date: string } };
  kv: { key: string; value: unknown };
  customFoods: { key: string; value: CustomFood };
  usage: { key: string; value: Usage };
  servings: { key: string; value: UserServings };
  offFoods: { key: string; value: OffFood };
  recipes: { key: string; value: StoredRecipe };
  body: { key: string; value: BodyEntry };
  activities: { key: string; value: Activity; indexes: { date: string } };
  water: { key: string; value: Water };
  templates: { key: string; value: MealTemplate };
  days: { key: string; value: DayMark };
  shopping: { key: string; value: ShopItem };
  prices: { key: string; value: FoodPrice };
  /** Sync bookkeeping: `${store}:${key}` → when the record last changed, or was deleted. */
  meta: { key: string; value: Meta };
}

/** The stores that sync between devices (kv: only the 'settings' key exists). */
export type SyncStore = 'entries' | 'customFoods' | 'usage' | 'servings' | 'offFoods' | 'recipes' | 'body' | 'activities' | 'water' | 'templates' | 'days' | 'shopping' | 'prices' | 'kv';
export const SYNC_STORES: SyncStore[] = ['entries', 'customFoods', 'usage', 'servings', 'offFoods', 'recipes', 'body', 'activities', 'water', 'templates', 'days', 'shopping', 'prices', 'kv'];

/** Last change of a record (ms since epoch); `del` marks a deletion so it can't come back on sync. */
export interface Meta {
  mt: number;
  del?: true;
}

export const metaKey = (store: SyncStore, key: string) => `${store}:${key}`;

let dbp: Promise<IDBPDatabase<Schema>> | undefined;

export function db() {
  dbp ??= openDB<Schema>('iron-log', 13, {
    async upgrade(d, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        d.createObjectStore('entries', { keyPath: 'id' }).createIndex('date', 'date');
        d.createObjectStore('kv');
      }
      if (oldVersion < 2) d.createObjectStore('customFoods', { keyPath: 'ref' });
      if (oldVersion < 3) {
        // Seed usage from the existing diary so recent/frequent foods work right away.
        const usage = d.createObjectStore('usage', { keyPath: 'foodRef' });
        const all = await tx.objectStore('entries').getAll();
        for (const u of usageFromEntries(all)) await usage.put(u);
      }
      if (oldVersion < 4) d.createObjectStore('servings', { keyPath: 'foodRef' });
      if (oldVersion < 5) d.createObjectStore('offFoods', { keyPath: 'ref' });
      if (oldVersion < 6) d.createObjectStore('recipes', { keyPath: 'ref' });
      if (oldVersion < 7) d.createObjectStore('body', { keyPath: 'date' });
      if (oldVersion < 8) {
        d.createObjectStore('activities', { keyPath: 'id' }).createIndex('date', 'date');
        d.createObjectStore('water', { keyPath: 'date' });
      }
      if (oldVersion < 9) {
        // Stamp every existing record now, so the change log covers everything (sync reads only
        // the log) and devices holding different pre-v9 versions of a record still converge.
        const meta = d.createObjectStore('meta');
        const mt = Date.now();
        for (const store of SYNC_STORES) {
          if (!d.objectStoreNames.contains(store)) continue; // added later (v10+), still empty
          const keys = store === 'kv' ? ((await tx.objectStore('kv').get('settings')) ? ['settings'] : []) : await tx.objectStore(store).getAllKeys();
          for (const key of keys) await meta.put({ mt }, metaKey(store, String(key)));
        }
      }
      if (oldVersion < 10) d.createObjectStore('templates', { keyPath: 'id' });
      if (oldVersion < 11) d.createObjectStore('days', { keyPath: 'date' });
      if (oldVersion < 12) d.createObjectStore('shopping', { keyPath: 'id' });
      if (oldVersion < 13) d.createObjectStore('prices', { keyPath: 'foodRef' });
    },
  });
  return dbp;
}

/**
 * Write records and record the change for sync, in one transaction. Every write to a synced store
 * goes through here (or stamps meta itself), so sync can never miss a change.
 */
export async function put<S extends SyncStore>(store: S, values: Schema[S]['value'][], key?: string): Promise<void> {
  const tx = (await db()).transaction([store, 'meta'], 'readwrite');
  const mt = Date.now();
  localChanges++;
  const os = tx.objectStore(store) as unknown as { put(v: unknown, k?: string): Promise<IDBValidKey> };
  const writes = values.map(async (v) => {
    const k = await os.put(v, key);
    await tx.objectStore('meta').put({ mt }, metaKey(store, String(k)));
  });
  await Promise.all([...writes, tx.done]);
}

/** Delete a record and leave a tombstone, so the deletion syncs instead of the record coming back. */
export async function del(store: SyncStore, key: string): Promise<void> {
  localChanges++;
  const tx = (await db()).transaction([store, 'meta'], 'readwrite');
  await Promise.all([tx.objectStore(store).delete(key), tx.objectStore('meta').put({ mt: Date.now(), del: true }, metaKey(store, key)), tx.done]);
}

export function usageFromEntries(entries: Entry[]): Usage[] {
  const map = new Map<string, Usage>();
  for (const e of [...entries].sort((a, b) => a.createdAt - b.createdAt)) {
    const u = map.get(e.foodRef);
    const next: Usage = { foodRef: e.foodRef, count: (u?.count ?? 0) + 1, lastUsed: e.createdAt, lastGrams: e.grams };
    if (e.unit && e.qty) Object.assign(next, { lastUnit: e.unit, lastQty: e.qty });
    map.set(e.foodRef, next);
  }
  return [...map.values()];
}

export async function listUsage(): Promise<Usage[]> {
  return (await db()).getAll('usage');
}

export async function putUsages(list: Usage[]): Promise<void> {
  if (list.length) await put('usage', list);
}

/** A food's use record removed (M64: a logged saved meal taken back with Ångra). */
export async function deleteUsage(ref: string): Promise<void> {
  await del('usage', ref);
}

export interface AllData {
  entries: Entry[];
  customFoods: CustomFood[];
  usage: Usage[];
  servings: UserServings[];
  offFoods: OffFood[];
  recipes: StoredRecipe[];
  body: BodyEntry[];
  activities: Activity[];
  water: Water[];
  /** Saved meals (absent in backups made before they existed). */
  templates?: MealTemplate[];
  /** Days marked complete (absent in older backups). */
  days?: DayMark[];
  /** The shopping list (absent in older backups). */
  shopping?: ShopItem[];
  /** What the user pays per food (absent in older backups). */
  prices?: FoodPrice[];
  settings?: Settings;
}

export async function listOffFoods(): Promise<OffFood[]> {
  return (await db()).getAll('offFoods');
}

export async function activitiesFor(date: string): Promise<Activity[]> {
  return (await db()).getAllFromIndex('activities', 'date', date);
}

export async function putActivity(a: Activity): Promise<void> {
  await put('activities', [a]);
}

export async function deleteActivity(id: string): Promise<void> {
  await del('activities', id);
}

export async function waterFor(date: string): Promise<number> {
  return (await (await db()).get('water', date))?.ml ?? 0;
}

/** Add `deltaMl` (may be negative) to a day's water in one transaction; returns the new total. */
export async function changeWater(date: string, deltaMl: number): Promise<number> {
  const tx = (await db()).transaction(['water', 'meta'], 'readwrite');
  const cur = (await tx.objectStore('water').get(date))?.ml ?? 0;
  const ml = Math.min(MAX_WATER_ML, Math.max(0, cur + deltaMl));
  await tx.objectStore('water').put({ date, ml });
  await tx.objectStore('meta').put({ mt: Date.now() }, metaKey('water', date));
  await tx.done;
  return ml;
}

export async function listTemplates(): Promise<MealTemplate[]> {
  return (await db()).getAll('templates');
}

export const stateOf = (m: DayMark | undefined): DayState => (!m ? 'auto' : m.skip ? 'skip' : 'complete');

export async function getDayState(date: string): Promise<DayState> {
  return stateOf(await (await db()).get('days', date));
}

export async function setDayState(date: string, state: DayState): Promise<void> {
  if (state === 'auto') await del('days', date);
  else await put('days', [{ date, updatedAt: Date.now(), ...(state === 'skip' ? { skip: true as const } : {}) }]);
}

/** Changes written on this device since it started (a cheap "has anything changed?" check). */
export let localChanges = 0;
/** Something was changed here (db-later.ts can't write to the counter itself). */
export const countChange = () => void localChanges++;

export async function listRecipes(): Promise<StoredRecipe[]> {
  return (await db()).getAll('recipes');
}

export async function listServings(): Promise<UserServings[]> {
  return (await db()).getAll('servings');
}

export async function putEntries(list: Entry[]): Promise<void> {
  await put('entries', list);
}

export async function listCustomFoods(): Promise<CustomFood[]> {
  return (await db()).getAll('customFoods');
}

export async function putCustomFood(f: CustomFood): Promise<void> {
  await put('customFoods', [f]);
}

/** All entries from `from` to `to` (inclusive, YYYY-MM-DD) via the date index. */
export async function entriesBetween(from: string, to: string): Promise<Entry[]> {
  return (await db()).getAllFromIndex('entries', 'date', IDBKeyRange.bound(from, to));
}

/**
 * How many days have something logged after `after` (YYYY-MM-DD; all days when undefined), counted up
 * to `cap` (M69): unique keys of the date index, no entries loaded.
 */
export async function loggedDaysAfter(after: string | undefined, cap: number): Promise<number> {
  const index = (await db()).transaction('entries').store.index('date');
  let cur = await index.openKeyCursor(after ? IDBKeyRange.lowerBound(after, true) : undefined, 'nextunique');
  let n = 0;
  while (cur && n < cap) {
    n++;
    cur = await cur.continue();
  }
  return n;
}

export async function entriesFor(date: string): Promise<Entry[]> {
  const list = await (await db()).getAllFromIndex('entries', 'date', date);
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

export async function putEntry(e: Entry): Promise<void> {
  await put('entries', [e]);
}

/** Several entries in one transaction (a whole meal): all of them or none, also if the app closes. */
export async function deleteEntries(ids: string[]): Promise<void> {
  if (!ids.length) return;
  localChanges++;
  const tx = (await db()).transaction(['entries', 'meta'], 'readwrite');
  const mt = Date.now();
  await Promise.all([
    ...ids.flatMap((id) => [tx.objectStore('entries').delete(id), tx.objectStore('meta').put({ mt, del: true }, metaKey('entries', id))]),
    tx.done,
  ]);
}

/**
 * Which of these food refs an entry or a saved meal still uses (M47: a quick entry's food goes with
 * its last entry). Walks the entries once, stopping when all are found; only called for quick foods.
 */
export async function refsInUse(refs: string[]): Promise<Set<string>> {
  const want = new Set(refs);
  const used = new Set<string>();
  const d = await db();
  for (const t of await d.getAll('templates')) for (const i of t.items) if (want.has(i.foodRef)) used.add(i.foodRef);
  let cursor = await d.transaction('entries').store.openCursor();
  while (cursor && used.size < want.size) {
    if (want.has(cursor.value.foodRef)) used.add(cursor.value.foodRef);
    cursor = await cursor.continue();
  }
  return used;
}

/** Remove a custom food for good (a quick entry's, once unused), as a deletion that syncs. */
export async function removeCustomFood(ref: string): Promise<void> {
  await del('customFoods', ref);
}

export async function getSettings(): Promise<Settings | undefined> {
  return (await (await db()).get('kv', 'settings')) as Settings | undefined;
}

/** Whether anything was ever logged here (cheap: a count). */
export async function hasEntries(): Promise<boolean> {
  return (await (await db()).count('entries')) > 0;
}

export async function saveSettings(s: Settings): Promise<void> {
  await put('kv', [s], 'settings');
}

export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Local calendar date as YYYY-MM-DD. */
export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + days));
}
