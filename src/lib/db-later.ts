// The parts of the store that only later screens use (M82): backups, body, shopping, prices. Not in the
// first bundle: never import this from what the start needs (db.ts, state.ts, Diary, app, main).
import { type Activity } from './activity';
import type { BodyEntry } from './body';
import type { StoredRecipe } from './recipes';
import type { MealTemplate } from './templates';
import type { FoodPrice, ShopItem } from './shopping';
import { addDays, type AllData, type DayState, db, del, type Entry, countChange, metaKey, type OffFood, put, type Schema, type Settings, stateOf, SYNC_STORES, type SyncStore, type Usage, usageFromEntries, type UserServings } from './db';

/** Where each synced store keeps its key (kv is keyed explicitly: only 'settings'). */
export const KEY_PATH: Record<Exclude<SyncStore, 'kv'>, string> = {
  entries: 'id',
  customFoods: 'ref',
  usage: 'foodRef',
  servings: 'foodRef',
  offFoods: 'ref',
  recipes: 'ref',
  body: 'date',
  activities: 'id',
  water: 'date',
  templates: 'id',
  days: 'date',
  shopping: 'id',
  prices: 'foodRef',
};

/** The database, for the sync engine (lib/sync.ts). Everything else goes through the functions here. */
export const openDb = () => db();

export async function putUsage(u: Usage): Promise<void> {
  await put('usage', [u]);
}

export async function exportAll(): Promise<AllData> {
  const d = await db();
  const [entries, customFoods, usage, servings, offFoods, recipes, body, activities, water, templates, days, shopping, prices, settings] = await Promise.all([
    d.getAll('entries'),
    d.getAll('customFoods'),
    d.getAll('usage'),
    d.getAll('servings'),
    d.getAll('offFoods'),
    d.getAll('recipes'),
    d.getAll('body'),
    d.getAll('activities'),
    d.getAll('water'),
    d.getAll('templates'),
    d.getAll('days'),
    d.getAll('shopping'),
    d.getAll('prices'),
    d.get('kv', 'settings') as Promise<Settings | undefined>,
  ]);
  return { entries, customFoods, usage, servings, offFoods, recipes, body, activities, water, templates, days, shopping, prices, settings };
}

/**
 * Restore a backup in one transaction. A restore only adds what is missing or older here: it never
 * writes over a newer local copy or over a later deletion, and restored records keep their own
 * change time (not "now") — so restoring an old backup can't undo newer edits, here or, via sync,
 * on a paired device.
 */
export async function importAll(data: AllData): Promise<void> {
  const tx = (await db()).transaction([...SYNC_STORES, 'meta'], 'readwrite');
  const meta = tx.objectStore('meta');
  const restore = async <S extends SyncStore>(
    store: S,
    item: Schema[S]['value'],
    key: string,
    mt: number,
    replaces: (cur: Schema[S]['value']) => boolean = () => false,
  ) => {
    const m = await meta.get(metaKey(store, key));
    if (m?.del && m.mt >= mt) return; // deleted after this copy was made
    const os = tx.objectStore(store) as unknown as { get(k: string): Promise<Schema[S]['value'] | undefined>; put(v: unknown, k?: string): Promise<unknown> };
    const cur = await os.get(key);
    if (cur !== undefined && !replaces(cur)) return;
    await os.put(item, store === 'kv' ? key : undefined);
    await meta.put({ mt: Math.max(mt, m && !m.del ? m.mt : 0) }, metaKey(store, key));
  };
  const puts: Promise<unknown>[] = [
    // Recipes, custom foods, body, saved meals: the newer version wins (an old backup must not undo edits).
    ...data.recipes.map((r) => restore('recipes', r, r.ref, r.updatedAt, (cur) => cur.updatedAt < r.updatedAt)),
    ...data.customFoods.map((f) => restore('customFoods', f, f.ref, f.updatedAt, (cur) => cur.updatedAt < f.updatedAt)),
    ...data.body.map((b) => restore('body', b, b.date, b.updatedAt, (cur) => cur.updatedAt < b.updatedAt)),
    ...(data.templates ?? []).map((m) => restore('templates', m, m.id, m.updatedAt, (cur) => cur.updatedAt < m.updatedAt)),
    ...(data.days ?? []).map((m) => restore('days', m, m.date, m.updatedAt)),
    ...(data.shopping ?? []).map((m) => restore('shopping', m, m.id, m.updatedAt, (cur) => cur.updatedAt < m.updatedAt)),
    ...(data.prices ?? []).map((m) => restore('prices', m, m.foodRef, m.updatedAt, (cur) => cur.updatedAt < m.updatedAt)),
    // Water: the larger total wins (a day only ever adds up). Raising a total here is a change now;
    // a day that was missing keeps time 0, so a paired device's own value for it wins.
    ...data.water.map(async (w) => {
      const cur = await tx.objectStore('water').get(w.date);
      if (cur && cur.ml >= w.ml) return;
      await tx.objectStore('water').put(w);
      await meta.put({ mt: cur ? Date.now() : 0 }, metaKey('water', w.date));
    }),
    // The rest: added when missing, kept when present.
    ...data.entries.map((e) => restore('entries', e, e.id, e.createdAt)),
    ...data.activities.map((a) => restore('activities', a, a.id, a.createdAt)),
    ...data.offFoods.map((f) => restore('offFoods', f, f.ref, f.fetchedAt)),
    ...data.usage.map((u) => restore('usage', u, u.foodRef, u.lastUsed)),
    ...data.servings.map((sv) => restore('servings', sv, sv.foodRef, 0)),
  ];
  // Settings from a backup replace this device's (the user chose to restore them).
  if (data.settings) {
    puts.push(tx.objectStore('kv').put(data.settings, 'settings').then(() => meta.put({ mt: Date.now() }, metaKey('kv', 'settings'))));
  }
  await Promise.all([...puts, tx.done]);
  // A backup without (or with older) use counts still has its diary: "Senaste", the usual amounts
  // and the search boost come from it (M71: after a restore only today's foods were "recent").
  await rebuildUsage();
}

/**
 * Use counts merged from the whole diary into what is stored (M71): a food missing gets its counts;
 * one known gets the larger count and, when the diary has a later use, that use's amount. Favourites
 * are kept; quick entries' hidden foods are left out (they never count, M47).
 */
export async function rebuildUsage(): Promise<void> {
  const d = await db();
  const [all, stored, custom] = await Promise.all([d.getAll('entries'), d.getAll('usage'), d.getAll('customFoods')]);
  const quick = new Set(custom.filter((f) => f.quick).map((f) => f.ref));
  const write = mergeUsage(stored, usageFromEntries(all.filter((e) => !quick.has(e.foodRef))));
  if (write.length) await put('usage', write);
}

/** The records to write so `stored` also knows what `fromDiary` says (pure; see rebuildUsage). */
export function mergeUsage(stored: Usage[], fromDiary: Usage[]): Usage[] {
  const byRef = new Map(stored.map((u) => [u.foodRef, u]));
  const out: Usage[] = [];
  for (const u of fromDiary) {
    const cur = byRef.get(u.foodRef);
    if (!cur) out.push(u);
    else if (u.count > cur.count || u.lastUsed > cur.lastUsed) {
      const later = u.lastUsed > cur.lastUsed;
      out.push({
        ...cur,
        count: Math.max(cur.count, u.count),
        lastUsed: Math.max(cur.lastUsed, u.lastUsed),
        ...(later ? { lastGrams: u.lastGrams, lastUnit: u.lastUnit, lastQty: u.lastQty } : {}),
      });
    }
  }
  return out;
}

/**
 * Erase this device. Device-local on purpose: the change log is cleared too, so a later sync with a
 * paired device copies its data back (like reinstalling) — wiping a phone before giving it away must
 * never delete the data on the user's other devices.
 */
export async function clearAll(): Promise<void> {
  const tx = (await db()).transaction([...SYNC_STORES, 'meta'], 'readwrite');
  await Promise.all([
    tx.objectStore('meta').clear(),
    tx.objectStore('activities').clear(),
    tx.objectStore('water').clear(),
    tx.objectStore('templates').clear(),
    tx.objectStore('days').clear(),
    tx.objectStore('shopping').clear(),
    tx.objectStore('prices').clear(),
    tx.objectStore('body').clear(),
    tx.objectStore('recipes').clear(),
    tx.objectStore('offFoods').clear(),
    tx.objectStore('entries').clear(),
    tx.objectStore('customFoods').clear(),
    tx.objectStore('usage').clear(),
    tx.objectStore('servings').clear(),
    tx.objectStore('kv').clear(),
    tx.done,
  ]);
}

export async function getOffFood(ref: string): Promise<OffFood | undefined> {
  return (await db()).get('offFoods', ref);
}

export async function putOffFood(f: OffFood): Promise<void> {
  await put('offFoods', [f]);
}

/** The last activities by day, newest first (M60). */
export async function recentActivities(max = 60): Promise<Activity[]> {
  const list: Activity[] = [];
  let c = await (await db()).transaction('activities').store.index('date').openCursor(null, 'prev');
  for (; c && list.length < max; c = await c.continue()) list.push(c.value);
  return list;
}

export async function putTemplate(m: MealTemplate): Promise<void> {
  await put('templates', [m]);
}

export async function deleteTemplate(id: string): Promise<void> {
  await del('templates', id);
}

/** Days marked by hand between two dates (inclusive). */
export async function dayStatesBetween(from: string, to: string): Promise<Map<string, DayState>> {
  const marks = await (await db()).getAll('days', IDBKeyRange.bound(from, to));
  return new Map(marks.map((m) => [m.date, stateOf(m)]));
}

export async function bodyBetween(from: string, to: string): Promise<BodyEntry[]> {
  return (await db()).getAll('body', IDBKeyRange.bound(from, to));
}

export async function listShopping(): Promise<ShopItem[]> {
  return (await db()).getAll('shopping');
}

/** Save and remove shopping items in one transaction (removals leave tombstones, so they sync). */
export async function changeShopping(items: ShopItem[], removed: string[]): Promise<void> {
  if (!items.length && !removed.length) return;
  const tx = (await db()).transaction(['shopping', 'meta'], 'readwrite');
  const mt = Date.now();
  countChange();
  const store = tx.objectStore('shopping');
  const meta = tx.objectStore('meta');
  await Promise.all([
    ...items.flatMap((i) => [store.put(i), meta.put({ mt }, metaKey('shopping', i.id))]),
    ...removed.flatMap((id) => [store.delete(id), meta.put({ mt, del: true }, metaKey('shopping', id))]),
    tx.done,
  ]);
}

export async function listPrices(): Promise<FoodPrice[]> {
  return (await db()).getAll('prices');
}

export async function putPrice(p: FoodPrice): Promise<void> {
  await put('prices', [p]);
}

/** Forget a food's price (a tombstone, so the removal syncs). */
export async function deletePrice(foodRef: string): Promise<void> {
  await del('prices', foodRef);
}

export async function listBody(): Promise<BodyEntry[]> {
  return (await db()).getAll('body');
}

export async function putBody(e: BodyEntry): Promise<void> {
  await put('body', [e]);
}

/** Several days at once (an Iron Notes import, M53): one transaction. */
export async function putBodies(list: BodyEntry[]): Promise<void> {
  if (list.length) await put('body', list);
}

export async function deleteBody(date: string): Promise<void> {
  await del('body', date);
}

export async function putRecipe(r: StoredRecipe): Promise<void> {
  await put('recipes', [r]);
}

export async function putServings(s: UserServings): Promise<void> {
  await put('servings', [s]);
}

/** The food has no measures of the user's own any more. */
export async function deleteServings(foodRef: string): Promise<void> {
  await del('servings', foodRef);
}

export async function getEntry(id: string): Promise<Entry | undefined> {
  return (await db()).get('entries', id);
}

/**
 * Logged dates walking back from `today` (unique index keys only — no entries loaded), stopping at
 * the first gap of more than one day: enough for the streak, O(streak) instead of O(history).
 */
export async function recentLoggedDates(today: string): Promise<Set<string>> {
  const out = new Set<string>();
  const index = (await db()).transaction('entries').store.index('date');
  let cur = await index.openKeyCursor(IDBKeyRange.upperBound(today), 'prevunique');
  let expected = today;
  while (cur) {
    const d = cur.key;
    // Allow "today not logged yet": the first expected day may be today or yesterday.
    if (d !== expected && !(out.size === 0 && d === addDays(today, -1))) break;
    out.add(d);
    expected = addDays(d, -1);
    cur = await cur.continue();
  }
  return out;
}

export async function deleteEntry(id: string): Promise<void> {
  await del('entries', id);
}

/** Replace one entry by others in one transaction (M50: a recipe split into its ingredients): never both, never neither. */
export async function replaceEntry(id: string, added: Entry[]): Promise<void> {
  countChange();
  const tx = (await db()).transaction(['entries', 'meta'], 'readwrite');
  const mt = Date.now();
  await Promise.all([
    tx.objectStore('entries').delete(id),
    tx.objectStore('meta').put({ mt, del: true }, metaKey('entries', id)),
    ...added.flatMap((e) => [tx.objectStore('entries').put(e), tx.objectStore('meta').put({ mt }, metaKey('entries', e.id))]),
    tx.done,
  ]);
}
