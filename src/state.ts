// App-wide reactive state (Preact signals) and the actions that change it.
import { computed, signal } from '@preact/signals';
import * as db from './lib/db';
import type { CustomFood, Entry, Meal, OffFood, Settings, Usage } from './lib/db';
import { getFoods, setCustomFoods, setSources, setUserBoosts, type Source } from './lib/foods';
import { detectLang, fmt, lang, loadLang, rememberLang, t, toLang } from './lib/i18n';
import { type Food, type Serving, dataLangOf, NUTRIENT_INDEX } from './lib/nutrients';
import { padVector, recipeToFood, type Recipe, type StoredRecipe } from './lib/recipes';
import { type Activity } from './lib/activity';
import type { ActivityType } from './lib/activity-types';
import { supplementServings, UNIT_GRAMS, type SupplementInfo } from './lib/supplements';
import { computeTargets, DEFAULT_PROFILE, migrateEnergyProfile, migrateGoal, normalizeOverrides, untouchedProfile, type Target } from './lib/targets';
import { scale, sum } from './lib/totals';
import { rememberAmount } from './lib/servings';
import { itemsFromEntries, type MealTemplate } from './lib/templates';
import { accept, dismiss, resetIfLogged, USUAL_RULES, type UsualMeal, type UsualState } from './lib/usual';
import { usageBoost } from './lib/rank';
import { BACKUP_DAYS, backupDue, countFrom, type BackupState } from './lib/backup-reminder';

export type View = 'diary' | 'nutrients' | 'body' | 'settings';

export const view = signal<View>('diary');
export const date = signal(db.isoDate(new Date()));
export const entries = signal<Entry[]>([]);
/** The day before the selected one: offers "same as yesterday" for empty meals. */
export const prevEntries = signal<Entry[]>([]);
/** Saved meals (not deleted). */
export const templates = signal<MealTemplate[]>([]);
/** A short message for the diary (e.g. foods of a saved meal that are no longer available). */
export const notice = signal<string | null>(null);
/** A new version was fetched in the background (sw.js, M39): offered as a restart. */
export const updateReady = signal(false);
/** Today's usual meals, by meal (see lib/usual.ts); empty when switched off. */
export const usual = signal<Partial<Record<Meal, UsualMeal>>>({});
/** When each meal usually is (M89), minutes after midnight; worked out with the usual meals. */
export const usualAt = signal<Partial<Record<Meal, number>>>({});
const USUAL_KEY = 'iron-log-usual';
/** Dismissals of "your usual" on this device. */
export const usualState = signal<UsualState>(readLocal(USUAL_KEY));
/** The selected day is marked complete (only read when adaptive expenditure is on). */
/** How the selected day counts in the adaptive estimate (M25; incomplete since M47). */
export const dayState = signal<db.DayState>('auto');
/** Now, refreshed when the app comes back to the foreground (time-of-day suggestions). */
export const clock = signal(Date.now());
/** Every food referenced on screen, built-in or custom, by ref. */
export const foods = signal<Map<string, Food>>(new Map());
export const customFoods = signal<CustomFood[]>([]);
/** Per-food usage (count, last amount, favourite), by food ref. */
export const usage = signal<Map<string, Usage>>(new Map());
/** The user's recipes (with a nutrition snapshot). */
export const recipes = signal<StoredRecipe[]>([]);
/** Products looked up on Open Food Facts (cached locally). */
export const offFoods = signal<OffFood[]>([]);
/** The user's own household measures, by food ref. */
export const userServings = signal<Map<string, Serving[]>>(new Map());
export const settings = signal<Settings>({
  lang: lang.value,
  profile: DEFAULT_PROFILE,
  targetOverrides: {},
  version: db.SETTINGS_VERSION,
});

/** The selected day's exercise and water (loaded with the day). */
export const dayActivities = signal<Activity[]>([]);
/** Activity names, loaded on demand — only days with activities need them. */
export const activityTypes = signal<ActivityType[] | null>(null);
let typesLoading = false;
export function loadActivityTypes(): void {
  if (activityTypes.value || typesLoading) return;
  typesLoading = true;
  void import('./lib/activity-types').then(
    (m) => void (activityTypes.value = m.ACTIVITIES),
    () => void (typesLoading = false), // offline before the chunk was cached: retry on the next load
  );
}
export const dayWater = signal(0);
export const burnedToday = computed(() => dayActivities.value.reduce((s, a) => s + a.kcal, 0));

export const targets = computed<Record<string, Target>>(() => {
  const t = computeTargets(settings.value);
  // Optional: eat back the day's exercise energy.
  if (settings.value.addBurnedToTarget && t.kcal?.min) t.kcal = { ...t.kcal, min: t.kcal.min + burnedToday.value };
  return t;
});

/** Nutrient totals for the selected day, in NUTRIENTS order. */
export const dayTotals = computed(() =>
  sum(
    entries.value.flatMap((e) => {
      const v = db.entryVector(e, foods.value);
      return v ? [scale(v, e.grams)] : [];
    }),
  ),
);

let loadSeq = 0;
/**
 * Show a day: its entries, activities, water and mark, then the names of its foods (which may need
 * the food data). `shown` is called once the day can be shown right (M70): at once when every food
 * it needs is already known, else after they are loaded — the first paint waits for that, so it
 * never shows "…" names and 0 kcal that then jump (review #97).
 */
export async function loadDay(d: string, shown?: () => void): Promise<void> {
  date.value = d;
  const seq = ++loadSeq;
  notice.value = null;
  const [list, acts, water, mark] = await Promise.all([
    db.entriesFor(d),
    db.activitiesFor(d),
    db.waterFor(d),
    settings.value.adaptive ? db.getDayState(d) : ('auto' as const), // only read when adaptive expenditure is on
  ]);
  if (seq !== loadSeq) return;
  // The day before only matters for empty meals ("same as yesterday"): skip it when all are logged.
  const empty = new Set(db.MEALS.filter((m) => !list.some((e) => e.meal === m)));
  const prev = empty.size ? (await db.entriesFor(db.addDays(d, -1))).filter((e) => empty.has(e.meal)) : [];
  if (seq !== loadSeq) return;
  entries.value = list;
  prevEntries.value = prev;
  dayState.value = mark;
  dayActivities.value = acts.sort((a, b) => a.createdAt - b.createdAt);
  if (acts.length) loadActivityTypes();
  dayWater.value = water;
  const refs = [...list, ...prev].map((e) => e.foodRef);
  if (refs.every((r) => foods.value.has(r))) shown?.();
  try {
    if (refs.length) await ensureFoods(refs);
  } finally {
    shown?.(); // a second call does nothing; also when the food files can't load (offline)
  }
  clock.value = Date.now();
  if (usualReady && d === db.isoDate(new Date())) void refreshUsual(d);
}

/** Make sure the given foods are in the `foods` map (fetching from the worker if needed). */
export async function ensureFoods(refs: string[]): Promise<void> {
  const missing = refs.filter((r) => !foods.value.has(r));
  if (!missing.length) return;
  const found = await getFoods(missing);
  foods.value = new Map([...foods.value, ...found]);
}

/** A logged amount: grams, plus the household measure it was entered in (if any). */
export interface Amount {
  grams: number;
  unit?: string;
  qty?: number;
}

export async function addEntry(meal: Meal, food: Food, amount: Amount): Promise<void> {
  const e: Entry = { id: db.newId(), date: date.value, meal, foodRef: food.ref, createdAt: Date.now(), ...measure(amount) };
  // Recipes can be edited later; keep what was eaten as logged.
  if (food.ref.startsWith('recipe:')) e.snap = food.per100g;
  foods.value = new Map(foods.value).set(food.ref, food);
  entries.value = [...entries.value, e];
  await db.putEntry(e);
  await recordUse(food.ref, amount);
}

/** Normalise an Amount: unit and qty are stored together or not at all. */
export function measure(a: Amount): Amount {
  return a.unit && a.qty ? { grams: a.grams, unit: a.unit, qty: a.qty } : { grams: a.grams };
}

export type EntryPatch = Partial<Pick<Entry, 'meal' | 'date' | 'foodRef'>> & { amount?: Amount };

export async function removeEntry(id: string): Promise<Removed> {
  return removeEntries([id]);
}

/**
 * Remove several entries at once (a whole meal, M41), in one transaction: never half a meal.
 * Returns how to take it back (M64's "Ångra"): the entries, and quick foods that went with them.
 */
export async function removeEntries(ids: string[]): Promise<Removed> {
  const gone = new Set(ids);
  const removed = entries.value.filter((x) => gone.has(x.id));
  const quick = [...new Set(removed.filter((x) => quickRefs.value.has(x.foodRef)).map((x) => x.foodRef))];
  entries.value = entries.value.filter((x) => !gone.has(x.id));
  await db.deleteEntries(ids);
  return { entries: removed, foods: quick.length ? await dropUnusedQuick(quick) : [] };
}

export interface Removed {
  entries: Entry[];
  foods: CustomFood[];
}

/** Undo a removal (M64): the same entries (same ids) and quick foods come back, newer than their deletion for sync. */
export async function restoreEntries(r: Removed): Promise<void> {
  if (r.foods.length) {
    const back = new Set(r.foods.map((f) => f.ref));
    customFoods.value = [...customFoods.value.filter((f) => !back.has(f.ref)), ...r.foods];
    syncCustomFoods();
    for (const f of r.foods) await db.putCustomFood(f);
  }
  // Stored first, then shown: what Ångra shows back is already safe from a reload.
  await db.putEntries(r.entries);
  const ids = new Set(entries.value.map((e) => e.id));
  // Only the day on screen shows them; another day gets them back in storage.
  const shown = r.entries.filter((e) => e.date === date.value && !ids.has(e.id));
  if (shown.length) entries.value = [...entries.value, ...shown].sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * A short message at the bottom of the screen with an optional "Ångra" (M64): after deleting an
 * entry or a meal, or logging a saved meal. One at a time; it goes by itself after a few seconds.
 */
export const toast = signal<{ text: string; undo?: () => Promise<void>; id: number } | null>(null);
let toastSeq = 0;
export function showToast(text: string, undo?: () => Promise<void>): void {
  const id = ++toastSeq;
  toast.value = { text, undo, id };
  setTimeout(() => {
    if (toast.value?.id === id) toast.value = null;
  }, TOAST_MS);
}
/** Long enough to read and reach the button on a slow phone, short enough not to linger. */
export const TOAST_MS = 8000;

/** Quick entries' foods (M47), hidden: skipped by usage and the shopping list. */
export const quickRefs = computed(() => new Set(customFoods.value.filter((f) => f.quick).map((f) => f.ref)));

/** A quick entry's food goes with its last entry (and saved meal), so they don't pile up (M47 review). */
async function dropUnusedQuick(refs: string[]): Promise<CustomFood[]> {
  const used = await db.refsInUse(refs);
  const drop = new Set(refs.filter((r) => !used.has(r)));
  if (!drop.size) return [];
  const dropped = customFoods.value.filter((f) => drop.has(f.ref));
  customFoods.value = customFoods.value.filter((f) => !drop.has(f.ref));
  syncCustomFoods();
  for (const r of drop) await db.removeCustomFood(r);
  return dropped;
}

export async function loadSettings(): Promise<void> {
  const s = await db.getSettings();
  if (s) {
    // Older versions stored overrides as plain min numbers.
    let next: Settings = { ...s, targetOverrides: normalizeOverrides(s.targetOverrides) };
    const v = s.version ?? 1;
    if (v < db.SETTINGS_VERSION) {
      // One-time moves, saved once; the user is told if their automatic energy target changed.
      let profile = s.profile;
      const told: Partial<Settings> = {};
      if (v < 2) {
        // tdeecalculator.net's activity levels.
        const m = migrateEnergyProfile(profile);
        profile = m.profile;
        if (m.kcalChanged) told.energyNotice = true;
      }
      if (v < 3) {
        // M35: the goal now sets the automatic target too.
        const m = migrateGoal(profile, s.goal, s.pace);
        profile = m.profile;
        if (m.changed) told.goalNotice = true;
      }
      // M65: the old default profile nobody filled in ("Kvinna", 2 000 kcal) is the standard one.
      if (v < 4 && untouchedProfile(profile)) profile = { ...profile, standard: true };
      next = { ...next, profile, version: db.SETTINGS_VERSION, ...told };
      await db.saveSettings(next);
    }
    // A removed language (M41c) becomes Swedish or English, saved once.
    const l = toLang(next.lang) ?? detectLang();
    if (l !== next.lang) {
      next = { ...next, lang: l };
      await db.saveSettings(next);
    }
    settings.value = next;
    lang.value = l;
  }
  // Also for new users (no saved settings): the default databases follow the language.
  setSources(activeSources(settings.value));
}

/** Databases searched: the user's choice, else by language (Swedish → Swedish data only). */
export function activeSources(s: Settings): Source[] {
  // Swedish data for languages that show Swedish names (sv, da); both databases for the rest.
  return s.sources?.length ? s.sources : dataLangOf(s.lang) === 'sv' ? ['slv'] : ['slv', 'usda'];
}

let langSwitch = 0;

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  // Strings first, so the switch is instant and complete; offline and never loaded → keep the current one.
  if (patch.lang) {
    const n = ++langSwitch;
    await loadLang(patch.lang);
    if (n !== langSwitch) return; // a later choice is already on its way
    rememberLang(patch.lang);
  }
  settings.value = { ...settings.value, ...patch };
  setSources(activeSources(settings.value));
  lang.value = settings.value.lang;
  document.documentElement.lang = lang.value;
  if ('usualOff' in patch) void refreshUsual(db.isoDate(new Date()), true);
  // Turned on: show the selected day's mark (it isn't read while off).
  if (patch.adaptive) void db.getDayState(date.value).then((m) => void (dayState.value = m));
  await db.saveSettings(settings.value);
}

// --- Custom foods ---

/**
 * Load the user's own foods (custom foods, scanned products, recipes) in parallel and hand them to
 * search once — one Map copy and one worker message instead of one per table.
 */
export async function loadLibrary(): Promise<void> {
  const [custom, off, rec] = await Promise.all([db.listCustomFoods(), db.listOffFoods(), db.listRecipes()]);
  customFoods.value = custom;
  offFoods.value = off;
  recipes.value = rec;
  syncCustomFoods();
}

/** Hand the user's own foods (custom + scanned products) to search and to the foods map. */
export function syncCustomFoods() {
  const custom = customFoods.value;
  const off = offFoods.value.map(toFood);
  const rec = recipes.value;
  const recFoods = rec.map((r) => recipeToFood(r, r));
  setCustomFoods(
    [...custom.filter((f) => !f.deleted).map(toFood), ...off, ...recFoods.filter((_, i) => !rec[i].deleted)],
    [...custom.map(toFood), ...off, ...recFoods],
  );
  const map = new Map(foods.value);
  for (const f of custom) map.set(f.ref, toFood(f));
  for (const f of off) map.set(f.ref, f);
  for (const f of recFoods) map.set(f.ref, f);
  foods.value = map;
}

export function toFood(f: Food & { supplement?: SupplementInfo }): Food {
  const { ref, sv, en } = f;
  const per100g = padVector(f.per100g); // short ones may be stored: an older restore didn't pad them (review of M57)
  const units = f.supplement ? supplementServings(f.supplement) : (f as CustomFood).quick ? [{ name: 'portion', g: 100 }] : f.units;
  const out: Food = units ? { ref, sv, en, per100g, units } : { ref, sv, en, per100g };
  // Search words (M36); products scanned before have at least their barcode. Older versions drop
  // `terms` on sync/backup (unknown field): forward-compatible, a new scan brings them back.
  const terms = f.terms ?? (ref.startsWith('off:') ? ref.slice(4) : undefined);
  if (terms) out.terms = terms;
  return out;
}

/** Energy and macros of a quick entry (M47): per portion; nutrients not given stay unknown. */
export interface QuickValues {
  name: string;
  kcal: number;
  protein?: number;
  carbs?: number;
  fat?: number;
}

// --- Usage: recent, frequent, favourites ---

export async function loadUsage(): Promise<void> {
  usage.value = new Map((await db.listUsage()).map((u) => [u.foodRef, u]));
  setUserBoosts(userBoosts(usage.value));
}

/** Ranking boost from history: grows with use (log scale, capped), extra for favourites. */
export function userBoosts(map: Map<string, Usage>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const u of map.values()) {
    const b = usageBoost(u.count, u.fav); // logged before: first among the matches (M62)
    if (b > 0) out[u.foodRef] = b;
  }
  return out;
}

async function recordUse(ref: string, amount: Amount) {
  await recordUses([[ref, amount]]);
}

/** Count uses of several foods (a whole meal) in one write; the same food may appear twice. */
export async function recordUses(list: [ref: string, amount: Amount][]) {
  const map = new Map(usage.value);
  const changed = new Map<string, Usage>();
  for (const [ref, amount] of list) {
    const prev = map.get(ref);
    const m = measure(amount);
    const u: Usage = {
      foodRef: ref,
      fav: prev?.fav,
      count: (prev?.count ?? 0) + 1,
      lastUsed: Date.now(),
      lastGrams: m.grams,
      lastUnit: m.unit,
      lastQty: m.qty,
      amounts: rememberAmount(prev?.amounts, m),
    };
    map.set(ref, u);
    changed.set(ref, u);
  }
  usage.value = map;
  setUserBoosts(userBoosts(map));
  await db.putUsages([...changed.values()]);
}

// --- Saved meals ---

/** A small per-device record in localStorage (a convenience: empty if storage is blocked). */
export function readLocal<T>(key: string): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as T;
  } catch {
    return {} as T;
  }
}

export function writeLocal(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // Private mode or storage blocked: kept until the app closes.
  }
}

export async function loadTemplates(): Promise<void> {
  templates.value = await db.listTemplates();
}

/**
 * Log a saved meal (or yesterday's meal) into `meal` of the selected day. Returns how many foods
 * were added; foods no longer available (a source turned off, an uncached product) are skipped
 * and the diary says so.
 */
export async function logItems(meal: Meal, items: MealTemplate['items']): Promise<number> {
  return (await logItemsList(meal, items)).length;
}

/** logItems, returning the new entries (for "Ångra", M64). */
export async function logItemsList(meal: Meal, items: MealTemplate['items']): Promise<Entry[]> {
  await ensureFoods(items.map((i) => i.foodRef));
  const now = Date.now();
  const list: Entry[] = [];
  items.forEach((i, n) => {
    const food = foods.value.get(i.foodRef);
    if (!food) return;
    const e: Entry = { id: db.newId(), date: date.value, meal, foodRef: i.foodRef, createdAt: now + n, ...measure(i) };
    if (i.foodRef.startsWith('recipe:')) e.snap = food.per100g;
    list.push(e);
  });
  const skipped = items.length - list.length;
  notice.value = skipped ? t('foodsUnavailable').replace('{n}', String(skipped)) : null;
  if (!list.length) return [];
  entries.value = [...entries.value, ...list];
  await db.putEntries(list);
  await recordUses(list.filter((e) => !quickRefs.value.has(e.foodRef)).map((e) => [e.foodRef, e]));
  return list;
}

/** Put foods' use records back as they were (undefined: the food had none, so it goes). */
export async function restoreUsage(before: Map<string, Usage | undefined>): Promise<void> {
  const map = new Map(usage.value);
  const back: Usage[] = [];
  for (const [ref, u] of before) {
    if (u) {
      map.set(ref, u);
      back.push(u);
    } else if (map.delete(ref)) await db.deleteUsage(ref);
  }
  usage.value = map;
  setUserBoosts(userBoosts(map));
  await db.putUsages(back);
}

/**
 * The quiet backup reminder (M69): true when about a month of logging has no backup on this device.
 * Checked once after start (the diary, when idle), never on the first paint.
 */
export const backupReminder = signal(false);
const BACKUP_KEY = 'iron-log-backup';
/**
 * The reminder's state: this device's own, in localStorage like `templateUse` — never in the synced
 * settings, where writing it would make this device's settings the newest and replace a paired
 * device's profile on the next sync; and untouched by a restore.
 */
export const backupState = signal<BackupState>(readLocal(BACKUP_KEY));
export function setBackupState(patch: BackupState): void {
  const next = { ...backupState.value, ...patch };
  for (const k of Object.keys(next) as (keyof BackupState)[]) if (next[k] === undefined) delete next[k];
  backupState.value = next;
  writeLocal(BACKUP_KEY, next);
}
let backupChecked = false;
/** Once per session (review #104): the diary mounts on every return to its tab. `force`: the switch. */
export async function checkBackupReminder(force = false): Promise<void> {
  const s = backupState.value;
  if (s.backupReminderOff || (backupChecked && !force)) return;
  backupChecked = true;
  backupReminder.value = backupDue(s, await db.loggedDaysAfter(countFrom(s), BACKUP_DAYS));
}
/** A backup was saved on this device: the count starts again. */
export function markBackedUp(): void {
  setBackupState({ backupAt: db.isoDate(new Date()) });
  backupReminder.value = false;
}

/** "Inte nu": quiet for another month of logging. */
export function snoozeBackupReminder(): void {
  setBackupState({ backupNudgeAt: db.isoDate(new Date()) });
  backupReminder.value = false;
}

/** Mark the selected day complete or incomplete; choosing the current mark again makes it automatic. */
export async function markDay(state: Exclude<db.DayState, 'auto'>): Promise<void> {
  const d = date.value;
  const next = dayState.value === state ? 'auto' : state;
  dayState.value = next;
  await db.setDayState(d, next);
}

// --- Your usual ---

let usualDay = '';
let usualReady = false;

/** Start "your usual" once the app has settled (main.tsx, after the food data started loading). */
export function enableUsual(): void {
  usualReady = true;
  const today = db.isoDate(new Date());
  if (date.value === today) void refreshUsual(today);
}

/**
 * Work out today's usual meals once per day, for the meals still empty today (a few weeks of
 * diary, read once). Also starts a dismissal streak over where the meal was logged since.
 */
export async function refreshUsual(today: string, force = false): Promise<void> {
  if (settings.value.usualOff) {
    usualDay = '';
    usual.value = {};
    usualAt.value = {};
    return;
  }
  if (usualDay === today && !force) return;
  usualDay = today;
  let find: typeof import('./lib/usual-find');
  let all: Entry[];
  try {
    [find, all] = await Promise.all([import('./lib/usual-find'), db.entriesBetween(db.addDays(today, -USUAL_RULES.maxLookback), today)]);
  } catch {
    usualDay = ''; // offline before the rules were ever cached: try again on the next load
    return;
  }
  const own = all.filter((e) => !supplementRefs.value.has(e.foodRef));
  if (usualDay === today) usualAt.value = find.usualTimes(today, own);
  let s = usualState.value;
  for (const meal of db.MEALS) s = resetIfLogged(s, meal, own.filter((e) => e.meal === meal).map((e) => e.date));
  if (s !== usualState.value) saveUsualState(s);
  // Only meals still empty today can be offered: only their history (and foods) matter.
  const empty = new Set(db.MEALS.filter((m) => !own.some((e) => e.date === today && e.meal === m)));
  const list = own.filter((e) => e.date !== today && empty.has(e.meal));
  await ensureFoods([...new Set(list.map((e) => e.foodRef))]);
  const kcalOf = (e: Entry) => {
    const v = db.entryVector(e, foods.value);
    return v ? scale(v, e.grams)[NUTRIENT_INDEX.kcal] ?? 0 : 0;
  };
  const out: Partial<Record<Meal, UsualMeal>> = {};
  for (const meal of empty) {
    const u = find.findUsual(today, meal, list, kcalOf);
    if (u) out[meal] = u;
  }
  if (usualDay === today) usual.value = out;
}

function saveUsualState(s: UsualState) {
  usualState.value = s;
  writeLocal(USUAL_KEY, s);
}

export function dismissUsual(meal: Meal): void {
  saveUsualState(dismiss(usualState.value, meal, date.value));
}

export async function logUsual(meal: Meal): Promise<number> {
  const u = usual.value[meal];
  if (!u || repeating) return 0;
  repeating = true;
  try {
    const n = await logItems(meal, u.items);
    if (n) saveUsualState(accept(usualState.value, meal));
    return n;
  } finally {
    repeating = false;
  }
}

let repeating = false;

/** Yesterday's foods in `meal`, logged again today (same amounts). A double tap logs them once. */
export async function repeatYesterday(meal: Meal): Promise<number> {
  if (repeating) return 0;
  repeating = true;
  try {
    const items = itemsFromEntries(prevEntries.value.filter((e) => e.meal === meal && !supplementRefs.value.has(e.foodRef)));
    const usedBefore = new Map(items.map((i) => [i.foodRef, usage.value.get(i.foodRef)]));
    const added = await logItemsList(meal, items);
    if (added.length) {
      // Say what landed, with a way back (M73).
      const kcal = added.reduce((sum, e) => sum + ((db.entryVector(e, foods.value)?.[NUTRIENT_INDEX.kcal] ?? 0) * e.grams) / 100, 0);
      showToast(t('toastSameAsYesterday').replace('{n}', String(added.length)).replace('{kcal}', fmt(kcal)), async () => {
        await removeEntries(added.map((e) => e.id));
        await restoreUsage(usedBefore); // the foods' use counts as they were
      });
    }
    return added.length;
  } finally {
    repeating = false;
  }
}

// --- User-defined household measures ---

export async function loadServings(): Promise<void> {
  userServings.value = new Map((await db.listServings()).map((s) => [s.foodRef, s.servings]));
}

// --- Recipes ---

export type RecipeDraft = Pick<Recipe, 'name' | 'ingredients' | 'servings' | 'cookedWeightG'> & { ref?: string };

/** Removes an activity; returns it so "Ångra" can put it back (M73). */
export async function removeActivity(id: string): Promise<Activity | undefined> {
  const a = dayActivities.value.find((x) => x.id === id);
  dayActivities.value = dayActivities.value.filter((x) => x.id !== id);
  await db.deleteActivity(id);
  return a;
}

/** Undo removeActivity: stored first, then shown if it belongs to the day on screen. */
export async function restoreActivity(a: Activity): Promise<void> {
  await db.putActivity(a);
  if (date.value === a.date && !dayActivities.value.some((x) => x.id === a.id)) {
    dayActivities.value = [...dayActivities.value, a].sort((x, y) => x.createdAt - y.createdAt);
  }
}

/** Add (or remove, with a negative amount) water for the selected day; never below 0. */
export async function addWater(ml: number): Promise<void> {
  const d = date.value;
  dayWater.value = Math.max(0, dayWater.value + ml); // instant feedback
  const total = await db.changeWater(d, ml); // the stored total is the truth
  if (date.value === d) dayWater.value = total;
}

// --- Supplements ---

let collator: Intl.Collator | undefined; // made when first sorted by: not at start (M79)

/** The user's supplements (custom foods measured per unit), alphabetical — deleted ones too. */
const allSupplements = computed(() => customFoods.value.filter((f) => f.supplement).sort((a, b) => (collator ??= new Intl.Collator('sv')).compare(a.sv, b.sv)));

/** Supplements for the diary card: current ones, plus deleted ones logged on the shown day. */
export const supplements = computed(() =>
  allSupplements.value.filter((f) => !f.deleted || entries.value.some((e) => e.foodRef === f.ref)),
);

/** Refs of current supplements: their entries show in the supplement card, not under meals. */
export const supplementRefs = computed(() => new Set(allSupplements.value.map((f) => f.ref)));

/** Quick log for the selected day: `qty` units of a supplement (1 unit is stored as 1 g). */
export async function takeSupplement(ref: string, qty: number): Promise<void> {
  const f = customFoods.value.find((x) => x.ref === ref);
  if (!f?.supplement) return;
  await addEntry('breakfast', toFood(f), { grams: qty * UNIT_GRAMS, unit: f.supplement.unit, qty });
}

/**
 * Daily checklist: log the daily dose, or remove it again. Unticking removes one entry only —
 * the latest daily dose — so extra doses logged by hand stay.
 */
export async function toggleSupplementTaken(ref: string): Promise<void> {
  const f = customFoods.value.find((x) => x.ref === ref);
  const dose = f?.supplement?.perDay || 1;
  const taken = entries.value.filter((e) => e.foodRef === ref);
  if (!taken.length) return takeSupplement(ref, dose);
  const last = [...taken].sort((a, b) => b.createdAt - a.createdAt);
  await removeEntry((last.find((e) => e.qty === dose) ?? last[0]).id);
}
