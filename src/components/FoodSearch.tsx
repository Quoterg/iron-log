import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addDays, entriesBetween, entryVector, isoDate, MEALS, type Entry, type Meal } from '../lib/db';
import { dayLabel } from '../lib/day-label';
import { searchFoods, unavailableSources } from '../lib/foods';
import { fmt, fmtAmount, lang, t, unitLabel } from '../lib/i18n';
import { foodName, NUTRIENT_INDEX, value, type Food } from '../lib/nutrients';
import { back, backTo, closeAll, open, replaceTop } from '../nav';
import { OFTEN_DAYS, oftenAt, STARTERS, type OftenFood } from '../lib/often';
import { addEntries, date, ensureFoods, entries, favourites, foods, logTemplate, offFoods, quickRefs, recent, recipeDraft, supplementRefs, templateDraft, templates, templateUse, updateEntry, usage, userServings, type Amount } from '../state';
import { currentAmount, GRAMS, initialAmount, servingsFor, toGrams } from '../lib/servings';
import { sortTemplates, withItem, type MealTemplate } from '../lib/templates';
import type { Usage } from '../lib/db';
import { Sheet } from './Sheet';

/**
 * Search foods to add to a meal, or to swap the food of an existing entry. One rule for every row
 * (M75): it shows an amount; "+" adds exactly that and stays here, for the next food; tapping the
 * row opens the food to change it first. A bar sums up what was added, and "Klar" closes.
 */
export default function FoodSearch(props: { meal: Meal; replaceEntryId?: string; pickIngredient?: boolean; forTemplate?: boolean }) {
  const { replaceEntryId, forTemplate } = props;
  const [meal, setMeal] = useState(props.meal);
  // Picking a food for a saved meal (M54) works like picking a recipe ingredient, but recipes are allowed.
  const pickIngredient = props.pickIngredient && !forTemplate;
  const picking = pickIngredient || forTemplate;
  const logging = !replaceEntryId && !picking;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[] | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // What this visit has added: the day's entries (or the draft's items) that weren't there when it opened.
  const [before] = useState(() => new Set(entries.value.map((e) => e.id)));
  const added = logging ? entries.value.filter((e) => !before.has(e.id)) : [];
  const [drafted, setDrafted] = useState(0);
  const busy = useRef(false);

  // The keyboard would cover half of the list: it opens by itself only when there is no habit to
  // show (M75). Otherwise the sheet takes the focus, so keyboard and screen-reader users are in it.
  const focusIn = (search: boolean) => (search ? inputRef.current : inputRef.current?.closest<HTMLElement>('.sheet'))?.focus();
  useEffect(() => focusIn(!logging), []);

  // The last weeks' entries, for "Ofta till middag" (M75): read once, when the search opens.
  const [history, setHistory] = useState<Entry[] | null>(null);
  useEffect(() => {
    if (!logging) return;
    let live = true;
    void entriesBetween(addDays(date.value, -OFTEN_DAYS), date.value).then(
      (l) => {
        if (!live) return;
        setHistory(l);
        if (!l.length) focusIn(true);
      },
      () => live && setHistory([]),
    );
    return () => void (live = false);
  }, []);
  // What was in the meal when the search opened stays out; what is added now stays in view, ticked.
  // For every meal at once, so that switching meal has its foods at hand.
  const oftenBy = useMemo(() => {
    const by = {} as Record<Meal, OftenFood[]>;
    for (const m of MEALS) {
      const there = new Set(entries.value.filter((e) => e.meal === m && before.has(e.id)).map((e) => e.foodRef));
      by[m] = history ? oftenAt(history, m, date.value, (r) => there.has(r) || supplementRefs.value.has(r) || quickRefs.value.has(r)) : [];
    }
    return by;
  }, [history]);
  const often = oftenBy[meal];
  const isOften = new Set(often.map((o) => o.ref));
  const listed = (u: Usage) => !isOften.has(u.foodRef) && !(pickIngredient && u.foodRef.startsWith('recipe:'));
  // In the order they had when the search opened: "+" must not move the rows under the finger. A food
  // starred meanwhile (on its own screen) moves to the favourites, last.
  const [lists] = useState(() => ({ favs: favourites.value.map((u) => u.foodRef), recents: recent.value, used: new Set(usage.value.keys()) }));
  const rank = (u: Usage) => (lists.favs.includes(u.foodRef) ? lists.favs.indexOf(u.foodRef) : lists.favs.length);
  const favs = favourites.value.filter(listed).sort((a, b) => rank(a) - rank(b));
  const recents = lists.recents.filter((u) => listed(u) && !usage.value.get(u.foodRef)?.fav);
  // Hardly anything logged yet: ordinary foods to start from instead of an empty page.
  const starters = logging && history && lists.used.size < 5 ? STARTERS[meal].filter((r) => !lists.used.has(r)) : [];
  const saved = useMemo(
    () => (logging ? sortTemplates(templates.value, templateUse.value, lang.value) : []),
    [templates.value, templateUse.value, lang.value],
  );
  // Saved meals show only before typing: resolve their foods only then.
  const refs = [...MEALS.flatMap((m) => oftenBy[m].map((o) => o.ref)), ...favs.map((u) => u.foodRef), ...recents.map((u) => u.foodRef), ...starters, ...(query.trim() ? [] : saved.flatMap((m) => m.items.map((i) => i.foodRef)))];
  // The lists appear together, once their foods are known: "Ofta till …" coming in above the others
  // would move a row away under the finger, and "+" logs at once.
  const [ready, setReady] = useState(!logging);
  useEffect(() => {
    const show = () => history && setReady(true);
    ensureFoods(refs).then(show, show);
  }, [refs.join(), history]);

  // Debounce lightly: search is fast, but avoid queueing work on every keypress on slow phones.
  useEffect(() => {
    if (!query.trim()) {
      setResults(null);
      return;
    }
    let live = true;
    setLoading(true);
    const h = setTimeout(async () => {
      // Ingredients can't be recipes (avoids stale nested recipes and cycles).
      const r = await searchFoods(query, lang.value, pickIngredient ? 'recipe:' : undefined);
      if (live) {
        setResults(r);
        setLoading(false);
      }
    }, 80);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [query]);

  // Ingredients can't be recipes (the worker already excludes them; quick lists are filtered here).
  const allowed = (f: Food) => !(pickIngredient && f.ref.startsWith('recipe:'));

  const pick = (f: Food, amount: Amount) => {
    // Copying the whole map re-runs everything that reads it: only when the food is new (M54).
    if (foods.value.get(f.ref) !== f) foods.value = new Map(foods.value).set(f.ref, f);
    if (forTemplate) {
      open({ kind: 'food', ref: f.ref, ingredient: true, forTemplate: true, amount });
    } else if (pickIngredient) {
      open({ kind: 'food', ref: f.ref, ingredient: true, amount });
    } else if (replaceEntryId) {
      void updateEntry(replaceEntryId, { foodRef: f.ref });
      back();
    } else {
      // Already adding several: the food screen returns here, not to the diary.
      open({ kind: 'food', ref: f.ref, meal, stay: added.length > 0, amount });
    }
  };

  /** "+": the amount shown, at once. */
  const add = async (f: Food, amount: Amount) => {
    if (busy.current) return; // a double tap on a slow phone adds once
    busy.current = true;
    try {
      if (forTemplate) templateDraft.value = withItem(templateDraft.value ?? [], { foodRef: f.ref, ...amount });
      else if (pickIngredient) {
        const d = recipeDraft.value;
        if (d) recipeDraft.value = { ...d, ingredients: [...d.ingredients, { foodRef: f.ref, ...amount }] };
      } else {
        await addEntries(meal, [{ food: f, amount }], t('toastLogged').replace('{name}', foodName(f, lang.value)).replace('{amount}', amountText(amount)));
        return;
      }
      if (foods.value.get(f.ref) !== f) foods.value = new Map(foods.value).set(f.ref, f);
      setDrafted((n) => n + 1);
    } finally {
      busy.current = false; // a failed write (e.g. storage full) must not leave the buttons dead
    }
  };

  const inMeal = new Set(
    forTemplate ? templateDraft.value?.map((i) => i.foodRef) : pickIngredient ? recipeDraft.value?.ingredients.map((i) => i.foodRef) : added.map((e) => e.foodRef),
  );
  // Swapping the food keeps the entry's grams, so that is what every row shows.
  const swapped = replaceEntryId ? entries.value.find((e) => e.id === replaceEntryId) : undefined;
  const ctx: Ctx = { pick, add: replaceEntryId ? undefined : add, inMeal, fixed: swapped && { grams: swapped.grams } };
  const addedKcal = added.reduce((s, e) => s + ((entryVector(e, foods.value)?.[NUTRIENT_INDEX.kcal] ?? 0) * e.grams) / 100, 0);
  const n = logging ? added.length : drafted;
  // A past or coming day is said in the title: "+" on another tab logs to the day last shown.
  const title = date.value === isoDate(new Date()) ? t(meal) : `${t(meal)} · ${dayLabel(date.value)}`;

  return (
    <Sheet title={forTemplate ? t('addFoodToMeal') : pickIngredient ? t('addIngredient') : replaceEntryId ? t('changeFood') : title}>
      <div class="search-row">
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder={t('searchPlaceholder')}
          value={query}
          onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)}
        />
        {logging && (
          <button class="btn" aria-label={t('scanBarcode')} onClick={() => open({ kind: 'scan', meal, stay: added.length > 0 })}>
            <Barcode />
          </button>
        )}
      </div>
      {logging && (
        <div class="pad meal-row">
          <div class="chips" role="group" aria-label={t('meal')}>
            {MEALS.map((m) => (
              <button key={m} class={m === meal ? 'chip on' : 'chip'} aria-pressed={m === meal} onClick={() => setMeal(m)}>
                {t(m)}
              </button>
            ))}
          </div>
        </div>
      )}
      {loading && !results && <p class="muted center">{t('loadingFoods')}</p>}
      {results && unavailableSources.value.length > 0 && (
        <p class="small warn pad" role="status">
          {t('sourcesUnavailable').replace('{list}', unavailableSources.value.map((s) => (s === 'usda' ? 'USDA' : 'Livsmedelsverket')).join(', '))}
        </p>
      )}
      {/* Say what else can be tried (M68); offline, that the barcode lookup is what needs a connection. */}
      {results && results.length === 0 && (
        <div class="pad center">
          <p class="muted">{t('noResults')}</p>
          <p class="muted small">{navigator.onLine === false ? t('noResultsOffline') : t('noResultsHint')}</p>
        </div>
      )}
      {results ? (
        <ul class="results">{results.filter(allowed).map((f) => row(f, ctx))}</ul>
      ) : query.trim() || !ready ? null : (
        <>
          <FoodList title={t(`often_${meal}`)} items={often} ctx={ctx} />
          <SavedMeals list={saved} meal={meal} />
          <FoodList title={t('favourites')} items={favs.map((u) => ({ ref: u.foodRef }))} ctx={ctx} />
          <FoodList title={t('recent')} items={recents.map((u) => ({ ref: u.foodRef }))} ctx={ctx} />
          <FoodList title={t('starters')} items={starters.map((ref) => ({ ref }))} ctx={ctx} />
          <ScannedList ctx={ctx} />
        </>
      )}
      {logging && (
        <div class="pad">
          {/* Eating out (M47): energy and macros without a food; replaces the search, so saving returns to the diary. */}
          <button class="btn wide" onClick={() => replaceTop({ kind: 'quick', meal, name: query.trim() })}>
            + {t('quickAdd')}
          </button>
          <button class="btn wide" onClick={() => open({ kind: 'editFood', name: query.trim(), meal })}>
            + {t('createFood')}
          </button>
          <button class="btn wide" onClick={() => open({ kind: 'recipe', meal })}>
            + {t('createRecipe')}
          </button>
        </div>
      )}
      {n > 0 && (
        <div class="done-bar">
          <span>{logging ? t('addedSoFar').replace('{n}', String(n)).replace('{kcal}', fmt(addedKcal)) : t('addedCount').replace('{n}', String(n))}</span>
          <button class="btn primary" onClick={() => (forTemplate ? backTo('template') : pickIngredient ? backTo('recipe') : closeAll())}>
            {t('welcomeDone')}
          </button>
        </div>
      )}
    </Sheet>
  );
}

/** Saved meals: "+" logs all their foods into the meal; the row opens them, to log only some (M50). */
function SavedMeals({ list, meal }: { list: MealTemplate[]; meal: Meal }) {
  // Synchronous guard: a double tap on a slow phone must not log the meal twice.
  const busy = useRef(false);
  const [parts, setParts] = useState<{ id: string; off: Set<number> } | null>(null);
  const [all, setAll] = useState(false);
  const kcal = useMemo(() => {
    const out = new Map<string, number>();
    for (const m of list) {
      out.set(m.id, m.items.reduce((s, i) => {
        const f = foods.value.get(i.foodRef);
        return s + (f ? (value(f.per100g, 'kcal') * i.grams) / 100 : 0);
      }, 0));
    }
    return out;
  }, [list, foods.value]);
  if (!list.length) return null;
  const log = async (m: MealTemplate) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await logTemplate(meal, m);
    } finally {
      busy.current = false;
    }
  };
  return (
    <>
      <h3 class="list-title">{t('savedMeals')}</h3>
      <ul class="results">
        {/* The most used few (they are sorted by use); the rest on request, so foods stay in view. */}
        {list.slice(0, all ? undefined : SAVED_SHOWN).map((m) => (
          <li key={m.id}>
            <div class="food-row">
              <button class="result" aria-expanded={parts?.id === m.id} onClick={() => setParts(parts?.id === m.id ? null : { id: m.id, off: new Set() })}>
                <span class="entry-name">{m.name}</span>
                <span class="num muted">
                  {t('foodsCount').replace('{n}', String(m.items.length))} · {fmt(kcal.get(m.id) ?? 0)} kcal
                </span>
              </button>
              <button class="btn add-btn" aria-label={t('addNamed').replace('{name}', m.name)} onClick={() => void log(m)}>
                +
              </button>
            </div>
            {/* Some of a saved meal (M50): all ticked, untick what isn't eaten this time. */}
            {parts?.id === m.id && (
              <div class="parts">
                {m.items.map((i, n) => {
                  const f = foods.value.get(i.foodRef);
                  return (
                    <label class="check" key={n}>
                      <input
                        type="checkbox"
                        checked={!parts.off.has(n)}
                        onChange={() => {
                          const off = new Set(parts.off);
                          if (!off.delete(n)) off.add(n);
                          setParts({ id: m.id, off });
                        }}
                      />
                      <span>
                        {f ? foodName(f, lang.value) : '…'}{' '}
                        <span class="muted small">{i.unit && i.qty ? `${fmtAmount(i.qty)} ${unitLabel(i.unit)}` : `${fmtAmount(i.grams)} g`}</span>
                      </span>
                    </label>
                  );
                })}
                <button
                  class="btn primary"
                  disabled={parts.off.size === m.items.length}
                  onClick={() => void log({ ...m, items: m.items.filter((_, n) => !parts.off.has(n)) }).then(() => setParts(null))}
                >
                  {t('addParts').replace('{n}', String(m.items.length - parts.off.size)).replace('{m}', String(m.items.length))}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!all && list.length > SAVED_SHOWN && (
        <button class="link" onClick={() => setAll(true)}>
          {t('showAllCount').replace('{n}', String(list.length))}
        </button>
      )}
    </>
  );
}

const SAVED_SHOWN = 3;

/**
 * Every scanned product (M36), most recently used first: found again without typing its name, even
 * long after it dropped out of "Senaste". Collapsed until asked for.
 */
const SCANNED_PAGE = 30;

function ScannedList({ ctx }: { ctx: Ctx }) {
  const [shown, setShown] = useState(0); // rows shown; 0 = collapsed
  const list = offFoods.value;
  const sorted = useMemo(() => {
    if (!shown) return [];
    const used = new Map(list.map((f) => [f.ref, usage.value.get(f.ref)?.lastUsed ?? 0]));
    return [...list].sort((a, b) => used.get(b.ref)! - used.get(a.ref)! || b.fetchedAt - a.fetchedAt);
  }, [list, usage.value, shown > 0]);
  if (!list.length) return null;
  return (
    <>
      <button class="link list-title" aria-expanded={shown > 0} onClick={() => setShown(shown ? 0 : SCANNED_PAGE)}>
        {shown ? '▾' : '▸'} {t('scannedFoods').replace('{n}', String(list.length))}
      </button>
      {shown > 0 && <ul class="results">{sorted.slice(0, shown).map((f) => row(foods.value.get(f.ref) ?? f, ctx))}</ul>}
      {shown > 0 && sorted.length > shown && (
        <button class="link" onClick={() => setShown(shown + SCANNED_PAGE)}>
          {t('showMore')}
        </button>
      )}
    </>
  );
}

/** What the rows can do: open the food, add it at the shown amount, and which are in the meal already. */
interface Ctx {
  pick: (f: Food, amount: Amount) => void;
  add?: (f: Food, amount: Amount) => Promise<void>;
  inMeal: Set<string>;
  /** The same amount on every row (swapping an entry's food). */
  fixed?: Amount;
}

const amountText = (a: Amount) => (a.unit && a.qty ? `${fmtAmount(a.qty)} ${unitLabel(a.unit)}` : `${fmtAmount(a.grams)} g`);

const Barcode = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" aria-hidden="true">
    <path stroke-width="1.6" d="M4 6v12M7 6v12M12.5 6v12M17 6v12M20 6v12" />
    <path stroke-width="2.6" d="M9.8 6v12M14.8 6v12" />
  </svg>
);

/** The amount the food screen would open with: the usual one, else 1 of its first measure, else 100 g. */
function usualAmountOf(f: Food): Amount {
  const servings = servingsFor(f, userServings.value.get(f.ref));
  const a = initialAmount(servings, undefined, usage.value.get(f.ref));
  const grams = toGrams(a.unit, a.qty, servings);
  return a.unit === GRAMS || !(grams > 0) ? { grams: grams > 0 ? grams : 100 } : { grams, unit: a.unit, qty: a.qty };
}

function FoodList({ title, items, ctx }: { title: string; items: { ref: string; amount?: Amount }[]; ctx: Ctx }) {
  const list = items.flatMap((i) => {
    const food = foods.value.get(i.ref);
    return food ? [{ food, amount: i.amount }] : [];
  });
  if (!list.length) return null;
  return (
    <>
      <h3 class="list-title">{title}</h3>
      <ul class="results">{list.map(({ food, amount }) => row(food, ctx, amount))}</ul>
    </>
  );
}

function row(f: Food, { pick, add, inMeal, fixed }: Ctx, given?: Amount) {
  // The amount it opens at (M67), as usually logged, else its first measure or 100 g: what "+" adds.
  // A meal's own amount is from its entries: weighed by the food's measures as they are now.
  const amount = fixed ?? (given ? currentAmount(given, servingsFor(f, userServings.value.get(f.ref))) : usualAmountOf(f));
  const per = (key: string) => (value(f.per100g, key) * amount.grams) / 100;
  const name = foodName(f, lang.value);
  const there = inMeal.has(f.ref);
  return (
    <li key={f.ref} class="food-row">
      <button class="result" onClick={() => pick(f, amount)}>
        <span class="entry-name">
          {name}
          {f.ref.startsWith('custom:') && (
            <span class="badge">{supplementRefs.value.has(f.ref) ? t('supplementBadge') : t('customBadge')}</span>
          )}
          {f.ref.startsWith('off:') && <span class="badge">{t('barcodeBadge')}</span>}
          {f.ref.startsWith('recipe:') && <span class="badge">{t('recipeBadge')}</span>}
          {f.ref.startsWith('usda:') && <span class="badge">USDA</span>}
        </span>
        <span class="num muted">
          {amountText(amount)} · {fmt(per('kcal'))} kcal · P {fmt(per('protein'))} · {t('carbsAbbr')} {fmt(per('carbs'))} · F {fmt(per('fat'))}
        </span>
      </button>
      {add && (
        <button class={there ? 'btn add-btn on' : 'btn add-btn'} aria-label={t('addNamed').replace('{name}', `${name}, ${amountText(amount)}`)} onClick={() => void add(f, amount)}>
          {there ? '✓' : '+'}
        </button>
      )}
    </li>
  );
}
