// The parts of the app's state and actions that only later screens use (M82): not in the first bundle.
// Never import this from what the start needs (state.ts, Diary, app, main).
import { computed, signal } from '@preact/signals';
import * as db from './lib/db';
import * as dbLater from './lib/db-later';
import type { CustomFood, Entry, Meal, OffFood, Usage } from './lib/db';
import { setUserBoosts } from './lib/foods';
import { fmt, t } from './lib/i18n';
import { type Food, type NutrientVector, type Serving, NUTRIENT_INDEX, NUTRIENTS } from './lib/nutrients';
import { recipeNutrition, splitRecipe, type StoredRecipe } from './lib/recipes';
import { burnedKcal, DEFAULT_WEIGHT_KG, type Activity } from './lib/activity';
import type { BodyEntry } from './lib/body';
import { type SupplementInfo } from './lib/supplements';
import { withEnergy } from './lib/targets';
import { correctAmount, isLatestEntry } from './lib/servings';
import { type MealTemplate, type TemplateUse } from './lib/templates';
import { afterRestore } from './lib/backup-reminder';
import { type Amount, backupReminder, backupState, checkBackupReminder, customFoods, date, dayActivities, ensureFoods, entries, type EntryPatch, foods, loadActivityTypes, logItemsList, measure, offFoods, quickRefs, type QuickValues, readLocal, type RecipeDraft, recipes, recordUses, removeEntries, restoreEntries, restoreUsage, setBackupState, settings, showToast, syncCustomFoods, templates, toFood, updateSettings, usage, userBoosts, userServings, writeLocal } from './state';

/** Entries of the period the Nutrients tab loaded last, reused by the sources sheet. */
export const periodCache = signal<{ key: string; entries: Entry[] } | null>(null);

const TEMPLATE_USE_KEY = 'iron-log-meal-use';

/** How often and when each saved meal was logged on this device (orders the list; not synced). */
export const templateUse = signal<TemplateUse>(readLocal(TEMPLATE_USE_KEY));

/** Log foods into a meal without leaving the search (M75), said in a toast with "Ångra" (their use counts too). */
export async function addEntries(meal: Meal, list: { food: Food; amount: Amount }[], text: string): Promise<void> {
  if (!list.length) return;
  const usedBefore = new Map(list.map(({ food }) => [food.ref, usage.value.get(food.ref)]));
  const now = Date.now();
  const added: Entry[] = list.map(({ food, amount }, i) => {
    const e: Entry = { id: db.newId(), date: date.value, meal, foodRef: food.ref, createdAt: now + i, ...measure(amount) };
    if (food.ref.startsWith('recipe:')) e.snap = food.per100g;
    return e;
  });
  const map = new Map(foods.value);
  for (const { food } of list) map.set(food.ref, food);
  foods.value = map;
  entries.value = [...entries.value, ...added];
  await db.putEntries(added);
  await recordUses(list.map(({ food, amount }) => [food.ref, amount]));
  showToast(text, async () => {
    await removeEntries(added.map((e) => e.id));
    await restoreUsage(usedBefore);
  });
}

export async function updateEntry(id: string, patch: EntryPatch): Promise<void> {
  const e = entries.value.find((x) => x.id === id) ?? (await dbLater.getEntry(id));
  if (!e) return;
  const { amount, ...rest } = patch;
  const next: Entry = { ...e, ...rest };
  // A measure belongs to a food ("2 st" of egg ≠ 2 st of banana): swapping the food keeps the grams.
  if (amount || patch.foodRef) {
    delete next.unit;
    delete next.qty;
  }
  if (amount) Object.assign(next, measure(amount));
  if (patch.foodRef) {
    await ensureFoods([patch.foodRef]);
    delete next.snap;
    if (patch.foodRef.startsWith('recipe:')) next.snap = foods.value.get(patch.foodRef)?.per100g;
  }
  // A corrected amount is remembered for next time (M67), if this is the food's latest entry.
  const u = usage.value.get(next.foodRef);
  if (amount && !patch.foodRef && u && !quickRefs.value.has(next.foodRef) && isLatestEntry(e.createdAt, u.lastUsed)) {
    await putUsage(correctAmount(u, measure(amount)));
  }
  // Moving to another day removes it from the day on screen.
  entries.value =
    next.date === date.value
      ? entries.value.map((x) => (x.id === id ? next : x))
      : entries.value.filter((x) => x.id !== id);
  await db.putEntry(next);
}

/**
 * A logged recipe as its ingredients (M50), in the same meal and place, so one can be changed for
 * this meal only; the recipe itself is unchanged. Returns how many entries replaced it (0: nothing done).
 */
export async function splitEntry(id: string): Promise<number> {
  const e = entries.value.find((x) => x.id === id);
  const r = e && recipes.value.find((x) => x.ref === e.foodRef);
  if (!e || !r) return 0;
  const parts = splitRecipe(e.grams, r);
  if (!parts.length) return 0;
  const original = e;
  await ensureFoods(parts.map((p) => p.foodRef));
  const added: Entry[] = parts.map((p, i) => ({ id: db.newId(), date: e.date, meal: e.meal, foodRef: p.foodRef, createdAt: e.createdAt + i, ...measure(p) }));
  const before = entries.value;
  entries.value = before.flatMap((x) => (x.id === id ? added : [x]));
  try {
    await dbLater.replaceEntry(id, added);
  } catch (err) {
    entries.value = before; // nothing was written: show what is stored
    throw err;
  }
  // Ångra (M73): the ingredients go and the logged recipe comes back, same id and place.
  showToast(t('toastSplit').replace('{name}', r.name).replace('{n}', String(added.length)), async () => {
    await removeEntries(added.map((x) => x.id));
    await restoreEntries({ entries: [original], foods: [] });
  });
  return added.length;
}

/**
 * Find a product by barcode: the local cache first (works offline), else Open Food Facts.
 * Throws OffError ('notFound' | 'network' | 'noData').
 */
export async function lookupBarcode(code: string): Promise<Food> {
  const ref = `off:${code}`;
  const cached = offFoods.value.find((f) => f.ref === ref) ?? (await dbLater.getOffFood(ref));
  if (cached) return toFood(cached);
  // The Open Food Facts client loads only for a product not seen before.
  const { fetchProduct } = await import('./lib/off');
  const food = await fetchProduct(code);
  await rememberOffFood(food);
  return food;
}

/** Keep an Open Food Facts product on this device (searchable, works offline). */
export async function rememberOffFood(food: Food): Promise<void> {
  const off: OffFood = { ...food, fetchedAt: Date.now() };
  offFoods.value = [...offFoods.value.filter((f) => f.ref !== food.ref), off];
  syncCustomFoods();
  await dbLater.putOffFood(off);
}

/** Create (no ref) or update a custom food. Returns its ref. */
export async function saveCustomFood(input: {
  ref?: string;
  name: string;
  per100g: NutrientVector;
  supplement?: SupplementInfo;
}): Promise<string> {
  const now = Date.now();
  const prev = input.ref ? customFoods.value.find((f) => f.ref === input.ref) : undefined;
  const food: CustomFood = {
    ref: prev?.ref ?? `custom:${db.newId()}`,
    sv: input.name.trim(),
    en: null,
    per100g: input.per100g,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
    // Editing a deleted food (opened from an old diary entry) must not bring it back into search.
    ...(prev?.deleted ? { deleted: true } : {}),
    ...(prev?.quick ? { quick: true as const } : {}),
    // Saved from the plain food editor: stay a supplement (values are per unit).
    ...((input.supplement ?? prev?.supplement) ? { supplement: input.supplement ?? prev!.supplement } : {}),
  };
  customFoods.value = prev
    ? customFoods.value.map((f) => (f.ref === food.ref ? food : f))
    : [...customFoods.value, food];
  syncCustomFoods();
  await db.putCustomFood(food);
  return food.ref;
}

/**
 * Log energy (and macros) without a food (M47): a hidden custom food holds the values, one portion =
 * 100 g, so totals, backup, sync and the food screen work as for any entry. Not added to usage
 * (recent, favourites, the usual meal), and never in search or the library.
 */
export async function addQuickEntry(meal: Meal, v: QuickValues): Promise<void> {
  const per100g: NutrientVector = NUTRIENTS.map(() => null);
  per100g[NUTRIENT_INDEX.kcal] = v.kcal;
  for (const k of ['protein', 'carbs', 'fat'] as const) if (v[k] != null) per100g[NUTRIENT_INDEX[k]] = v[k]!;
  const now = Date.now();
  const food: CustomFood = { ref: `custom:${db.newId()}`, sv: v.name.trim(), en: null, per100g, createdAt: now, updatedAt: now, deleted: true, quick: true };
  customFoods.value = [...customFoods.value, food];
  syncCustomFoods();
  await db.putCustomFood(food);
  const e: Entry = { id: db.newId(), date: date.value, meal, foodRef: food.ref, createdAt: now, grams: 100, unit: 'portion', qty: 1 };
  entries.value = [...entries.value, e];
  await db.putEntry(e);
}

/** Hide a custom food from search; diary entries that use it keep working. */
export async function deleteCustomFood(ref: string): Promise<void> {
  const f = customFoods.value.find((x) => x.ref === ref);
  if (!f) return;
  const put = async (x: CustomFood) => {
    customFoods.value = customFoods.value.map((y) => (y.ref === ref ? x : y));
    syncCustomFoods();
    await db.putCustomFood(x);
  };
  await put({ ...f, deleted: true, updatedAt: Date.now() });
  // It leaves the search, not the diary; Ångra instead of a question first (M56).
  showToast(t('toastDeleted').replace('{name}', f.sv), () => put({ ...f, updatedAt: Date.now() }));
}

async function putUsage(u: Usage) {
  usage.value = new Map(usage.value).set(u.foodRef, u);
  setUserBoosts(userBoosts(usage.value));
  await dbLater.putUsage(u);
}

export async function toggleFavourite(ref: string): Promise<void> {
  const prev = usage.value.get(ref);
  await putUsage({ foodRef: ref, count: 0, lastUsed: 0, lastGrams: 100, ...prev, fav: !prev?.fav });
}

function isHidden(ref: string) {
  return customFoods.value.some((f) => f.ref === ref && f.deleted);
}

/** Favourites (most used first) and other recently used foods (newest first). */
export const favourites = computed(() =>
  [...usage.value.values()].filter((u) => u.fav && !isHidden(u.foodRef)).sort((a, b) => b.count - a.count),
);

export const recent = computed(() =>
  [...usage.value.values()]
    .filter((u) => u.lastUsed > 0 && !u.fav && !isHidden(u.foodRef))
    .sort((a, b) => b.lastUsed - a.lastUsed)
    .slice(0, 15),
);

// --- Copy meals / days ---

/** Copy the selected day's entries (or `from`), optionally one meal, to another date and meal. */
export async function copyEntries(opts: { from?: Entry[]; fromMeal?: Meal; only?: ReadonlySet<string>; toDate: string; toMeal?: Meal }): Promise<number> {
  const src = (opts.from ?? entries.value).filter((e) => (!opts.fromMeal || e.meal === opts.fromMeal) && (!opts.only || opts.only.has(e.id)));
  if (!src.length) return 0;
  const now = Date.now();
  const copies: Entry[] = src.map((e, i) => ({
    ...e,
    id: db.newId(),
    date: opts.toDate,
    meal: opts.toMeal ?? e.meal,
    createdAt: now + i, // keep the original order
  }));
  await db.putEntries(copies);
  if (opts.toDate === date.value) entries.value = [...entries.value, ...copies];
  return copies.length;
}

/** Create (no id) or update a saved meal. */
export async function saveTemplate(input: { id?: string; name: string; items: MealTemplate['items'] }): Promise<void> {
  const now = Date.now();
  const prev = input.id ? templates.value.find((m) => m.id === input.id) : undefined;
  const m: MealTemplate = { id: prev?.id ?? db.newId(), name: input.name.trim(), items: input.items, createdAt: prev?.createdAt ?? now, updatedAt: now };
  templates.value = prev ? templates.value.map((x) => (x.id === m.id ? m : x)) : [...templates.value, m];
  await dbLater.putTemplate(m);
}

export async function deleteTemplate(id: string): Promise<void> {
  const m = templates.value.find((x) => x.id === id);
  templates.value = templates.value.filter((x) => x.id !== id);
  await dbLater.deleteTemplate(id);
  if (m) {
    showToast(t('toastDeleted').replace('{name}', m.name), async () => {
      const back = { ...m, updatedAt: Date.now() };
      templates.value = [...templates.value, back];
      await dbLater.putTemplate(back);
    });
  }
}

export async function logTemplate(meal: Meal, m: MealTemplate): Promise<number> {
  // What Ångra puts back (M64 review): the foods' use records and the meal's own count, as before.
  const usedBefore = new Map(m.items.map((i) => [i.foodRef, usage.value.get(i.foodRef)]));
  const added = await logItemsList(meal, m.items);
  if (added.length) {
    const cur = templateUse.value[m.id];
    templateUse.value = { ...templateUse.value, [m.id]: { n: (cur?.n ?? 0) + 1, last: Date.now() } };
    writeLocal(TEMPLATE_USE_KEY, templateUse.value);
    // Several foods land at once: say what was added, with a way back (M64).
    const kcal = added.reduce((s, e) => s + ((db.entryVector(e, foods.value)?.[NUTRIENT_INDEX.kcal] ?? 0) * e.grams) / 100, 0);
    const text = (added.length === 1 ? t('toastAddedOne') : t('toastAdded'))
      .replace('{name}', m.name)
      .replace('{n}', String(added.length))
      .replace('{kcal}', fmt(kcal));
    showToast(text, async () => {
      await removeEntries(added.map((e) => e.id));
      const use = { ...templateUse.value };
      if (cur) use[m.id] = cur;
      else delete use[m.id];
      templateUse.value = use;
      writeLocal(TEMPLATE_USE_KEY, use);
      await restoreUsage(usedBefore);
    });
  }
  return added.length;
}

/** A backup was restored (review #104): this device's data is in a backup, so the count starts again. */
export function markRestored(): void {
  setBackupState(afterRestore(backupState.value, db.isoDate(new Date())));
}

/** The switch in Settings (review #104): off takes a showing card away at once; on checks again. */
export async function setBackupReminder(on: boolean): Promise<void> {
  setBackupState({ backupReminderOff: on ? undefined : true });
  if (on) await checkBackupReminder(true);
  else backupReminder.value = false;
}

export async function addServing(ref: string, s: Serving): Promise<void> {
  const list = [...(userServings.value.get(ref) ?? []).filter((x) => x.name !== s.name), s];
  userServings.value = new Map(userServings.value).set(ref, list);
  await dbLater.putServings({ foodRef: ref, servings: list });
}

/** Remove a measure of the user's own (M55); entries logged with it keep their grams. */
export async function removeServing(ref: string, name: string): Promise<void> {
  const before = userServings.value.get(ref) ?? [];
  const set = async (list: Serving[]) => {
    const map = new Map(userServings.value);
    if (list.length) map.set(ref, list);
    else map.delete(ref);
    userServings.value = map;
    await (list.length ? dbLater.putServings({ foodRef: ref, servings: list }) : dbLater.deleteServings(ref));
  };
  const gone = before.find((s) => s.name === name);
  await set(before.filter((s) => s !== gone));
  // Put back into the list as it is then: another may have been added meanwhile.
  showToast(t('toastDeleted').replace('{name}', name), async () => void (gone && (await addServing(ref, gone))));
}

/** The recipe being edited (shared by the editor and the add-ingredient flow). */
export const recipeDraft = signal<RecipeDraft | null>(null);

/** The foods of the saved meal being edited (shared by its sheet and the add-food flow, M54). */
export const templateDraft = signal<MealTemplate['items'] | null>(null);

/** Create (no ref) or update a recipe; nutrition is computed from the ingredients now. Returns its ref. */
export async function saveRecipe(draft: RecipeDraft): Promise<string> {
  await ensureFoods(draft.ingredients.map((i) => i.foodRef));
  // Snapshot each ingredient's values so it can't silently drop out later.
  const ingredients = draft.ingredients.map((i) => {
    const per100g = foods.value.get(i.foodRef)?.per100g ?? i.per100g;
    return per100g ? { ...i, per100g } : i;
  });
  const n = recipeNutrition({ ...draft, ingredients }, foods.value);
  // Never store under-counted nutrition (the editor blocks this too).
  if (n.missing.length) throw new Error(`Recipe ingredients without data: ${n.missing.join(', ')}`);
  const now = Date.now();
  const prev = draft.ref ? recipes.value.find((r) => r.ref === draft.ref) : undefined;
  const r: StoredRecipe = {
    ref: prev?.ref ?? `recipe:${db.newId()}`,
    name: draft.name.trim(),
    ingredients,
    servings: draft.servings,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
    per100g: n.per100g,
    portionG: n.portionG,
    totalG: n.totalG,
  };
  if (draft.cookedWeightG) r.cookedWeightG = draft.cookedWeightG;
  recipes.value = prev ? recipes.value.map((x) => (x.ref === r.ref ? r : x)) : [...recipes.value, r];
  syncCustomFoods();
  await dbLater.putRecipe(r);
  return r.ref;
}

/** Hide a recipe from search; diary entries that use it keep working. */
export async function deleteRecipe(ref: string): Promise<void> {
  const r = recipes.value.find((x) => x.ref === ref);
  if (!r) return;
  const next = { ...r, deleted: true, updatedAt: Date.now() };
  const put = async (x: StoredRecipe) => {
    recipes.value = recipes.value.map((y) => (y.ref === ref ? x : y));
    syncCustomFoods();
    await dbLater.putRecipe(x);
  };
  await put(next);
  showToast(t('toastDeleted').replace('{name}', r.name), () => put({ ...r, updatedAt: Date.now() }));
}

// --- Body log ---

/** Body measurements, loaded when the Body tab opens (not needed for the first screen). */
export const bodyLog = signal<BodyEntry[] | null>(null);

export async function loadBody(): Promise<void> {
  bodyLog.value ??= await dbLater.listBody();
}

/**
 * Save a day's measurements (empty → delete the day). The latest measurement also updates the
 * profile's weight/body fat, so automatic energy follows your weight.
 */
export async function saveBody(e: BodyEntry): Promise<void> {
  // Never in the future: a future entry would become the "latest" weight.
  if (e.date > db.isoDate(new Date())) throw new Error('Body entry in the future');
  await loadBody();
  const empty = e.weightKg == null && e.bodyFatPct == null && e.waistCm == null;
  const rest = (bodyLog.value ?? []).filter((x) => x.date !== e.date);
  bodyLog.value = empty ? rest : [...rest, e];
  if (empty) await dbLater.deleteBody(e.date);
  else await dbLater.putBody(e);
  await profileFromBody();
}

/** Days of measurements from elsewhere (Iron Notes, M53), already merged: written in one go. */
export async function importBody(list: BodyEntry[]): Promise<void> {
  if (!list.length) return;
  await loadBody();
  const dates = new Set(list.map((e) => e.date));
  bodyLog.value = [...(bodyLog.value ?? []).filter((x) => !dates.has(x.date)), ...list];
  await dbLater.putBodies(list);
  await profileFromBody();
}

/**
 * The newest measurement drives the profile's weight and body fat (also after deleting the newest
 * one), so automatic energy follows your weight; with none left, the profile keeps what was typed.
 */
async function profileFromBody(): Promise<void> {
  const latest = (metric: 'weightKg' | 'bodyFatPct') =>
    (bodyLog.value ?? []).filter((x) => x[metric] != null).sort((a, b) => b.date.localeCompare(a.date))[0]?.[metric];
  const p = settings.value.profile;
  const weightKg = latest('weightKg') ?? p.weightKg;
  const bodyFatPct = latest('bodyFatPct') ?? p.bodyFatPct;
  if (weightKg !== p.weightKg || bodyFatPct !== p.bodyFatPct) {
    await updateSettings({ profile: withEnergy({ ...p, weightKg, bodyFatPct }, settings.value.goal, settings.value.pace) });
  }
}

// --- Activity & water ---

export async function addActivity(type: string, met: number, minutes: number): Promise<void> {
  const kcal = burnedKcal(met, settings.value.profile.weightKg ?? DEFAULT_WEIGHT_KG, minutes);
  const a: Activity = { id: db.newId(), date: date.value, type, minutes, kcal, createdAt: Date.now() };
  dayActivities.value = [...dayActivities.value, a];
  loadActivityTypes();
  await db.putActivity(a);
  // A day load that read the store before this write must not drop the new activity.
  if (date.value === a.date && !dayActivities.value.some((x) => x.id === a.id)) {
    dayActivities.value = [...dayActivities.value, a];
  }
}

/** A logged activity was corrected (M60): same id and day. */
export async function updateActivity(a: Activity): Promise<void> {
  dayActivities.value = dayActivities.value.map((x) => (x.id === a.id ? a : x));
  await db.putActivity(a);
}
