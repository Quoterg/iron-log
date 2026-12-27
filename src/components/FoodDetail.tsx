import { useEffect, useRef, useState } from 'preact/hooks';
import { ensurePriceBook, priceBook } from '../lib/cost';
import { databaseOf, offProductUrl, reportUrl } from '../lib/contribute';
import { MEALS, type Meal } from '../lib/db';
import { lazyView } from '../lazy';
import { decimalComma, fmt, fmtAmount, lang, parseNum, t, unitLabel } from '../lib/i18n';
import { currentAmount, GRAMS, initialAmount, servingsFor, toGrams } from '../lib/servings';
import { foodName, NUTRIENT_INDEX, value } from '../lib/nutrients';
import { scale } from '../lib/totals';
import { changedSince } from '../lib/recipes';
import { back, backTo, closeAll, open } from '../nav';
import { mealAt } from '../lib/usual';
import { withItem } from '../lib/templates';
import { entryVector } from '../lib/db';
import {
  addEntry,
  addServing,
  date as currentDate,
  entries,
  foods,
  deleteRecipe,
  ensureFoods,
  recipeDraft,
  templateDraft,
  recipes,
  removeEntry,
  removeServing,
  restoreEntries,
  showToast,
  splitEntry,
  supplementRefs,
  toggleFavourite,
  updateEntry,
  settings,
  usage,
  userServings,
} from '../state';
import { NutrientGroups } from './NutrientGroups';
import { Sheet } from './Sheet';

/** "What if" (M27): loaded with the first food screen that shows it. */
const whatIf = lazyView(() => import('./WhatIf'));

const QUICK_GRAMS = [25, 50, 100, 150, 200, 300];
const QUICK_QTY = [0.5, 1, 2, 3];
/** Multiples of the usual amount (portion memory). */
const MULTIPLES = [0.5, 1, 1.5, 2];

const numText = (n: number) => String(n).replace('.', decimalComma() ? ',' : '.');

/**
 * A food with all its nutrients for the chosen amount. Adds a new entry (`meal`)
 * or edits an existing one (`entryId`): amount, meal, date, or swap the food.
 */
interface Props {
  foodRef: string;
  meal?: Meal;
  entryId?: string;
  /** Choosing an amount for a recipe ingredient (new, or `ingredientIndex` to edit). */
  ingredient?: boolean;
  ingredientIndex?: number;
  /** Adding several foods (M75): back to the search afterwards, not to the diary. */
  stay?: boolean;
  /** The amount shown on the row that was tapped: it opens at that one, not another (M75). */
  amount?: { grams: number; unit?: string; qty?: number };
  /** With `ingredient`: the amount is for a saved meal's item (M54), not a recipe's. */
  forTemplate?: boolean;
}

/** Opened from a list of names only (a nutrient's richest foods), the food is fetched first. */
export default function FoodDetail(props: Props) {
  const ref = (props.entryId ? entries.value.find((e) => e.id === props.entryId)?.foodRef : undefined) ?? props.foodRef;
  const known = foods.value.has(ref);
  useEffect(() => void (known || ensureFoods([ref]).catch(() => {})), [ref, known]);
  return known ? <Detail {...props} /> : <Sheet title="">{null}</Sheet>;
}

function Detail(props: Props) {
  const entry = props.entryId ? entries.value.find((e) => e.id === props.entryId) : undefined;
  const ref = entry?.foodRef ?? props.foodRef;
  const food = foods.value.get(ref);

  const used = usage.value.get(ref);
  const servings = food ? servingsFor(food, userServings.value.get(ref)) : [];
  // Start from the entry being edited, else the amount and measure used last time.
  // (By today's measures: one removed since leaves its grams.)
  const asked =
    props.ingredientIndex != null ? (props.forTemplate ? templateDraft.value : recipeDraft.value?.ingredients)?.[props.ingredientIndex] : props.amount;
  const given = asked && currentAmount(asked, servings);
  const [init] = useState(() =>
    given
      ? given.unit && given.qty
        ? { unit: given.unit, qty: given.qty }
        : { unit: 'g', qty: given.grams }
      : initialAmount(servings, entry, used),
  );
  const [unit, setUnit] = useState(init.unit);
  const [splitAsk, setSplitAsk] = useState(false);
  const [qtyText, setQtyText] = useState(numText(init.qty));
  const [adding, setAdding] = useState(false);
  const [meal, setMeal] = useState<Meal>(entry?.meal ?? props.meal ?? mealAt(new Date()));
  const [day, setDay] = useState(entry?.date ?? currentDate.value);
  // Synchronous guard: a double tap on a slow phone must not log the food twice.
  const busy = useRef(false);

  if (!food) return null; // FoodDetail waits for it
  const qty = parseNum(qtyText);
  const g = toGrams(unit, qty, servings);
  const valid = g > 0 && g < 100000;
  const amount = unit === GRAMS ? { grams: g } : { grams: g, unit, qty };
  // An entry shows what was logged (a recipe's values at the time), not the current recipe.
  const per100g = (entry && entryVector(entry, foods.value)) || food.per100g;
  const amounts = scale(per100g, valid ? g : 0);
  const isCustom = ref.startsWith('custom:');
  const multiples = !entry && !props.ingredient && !!used?.lastUsed && unit === init.unit;

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!valid || busy.current) return;
    busy.current = true;
    if (props.forTemplate) {
      templateDraft.value = withItem(templateDraft.value ?? [], { foodRef: ref, ...amount }, props.ingredientIndex);
      backTo('template');
    } else if (props.ingredient) {
      const d = recipeDraft.value;
      if (d) {
        const ing = { foodRef: ref, ...amount };
        const list = [...d.ingredients];
        if (props.ingredientIndex != null) list[props.ingredientIndex] = ing;
        else list.push(ing);
        recipeDraft.value = { ...d, ingredients: list };
      }
      // Back to the recipe editor, wherever it is in the stack.
      backTo('recipe');
    } else if (entry) {
      await updateEntry(entry.id, { amount, meal, date: day });
      back();
    } else {
      await addEntry(meal, food, amount);
      if (props.stay) backTo('search');
      else closeAll();
    }
  };

  return (
    <Sheet title={props.forTemplate ? t('savedMeal') : props.ingredient ? t('ingredient') : entry ? t(entry.meal) : t(meal)}>
      <form class="amount" onSubmit={submit}>
        <div class="title-row">
          <h3>
            {foodName(food, lang.value)}
            {isCustom && <span class="badge">{t('customBadge')}</span>}
          </h3>
          <button
            type="button"
            class={used?.fav ? 'btn small fav on' : 'btn small fav'}
            aria-pressed={!!used?.fav}
            onClick={() => void toggleFavourite(ref)}
          >
            {used?.fav ? t('isFavourite') : t('addFavourite')}
          </button>
        </div>
        <div class="amount-row">
          <label>
            {t('amount')}
            <input
              type="text"
              inputMode="decimal"
              value={qtyText}
              aria-label={t('amount')}
              aria-invalid={!valid}
              onInput={(e) => setQtyText((e.currentTarget as HTMLInputElement).value)}
            />
          </label>
          <label>
            {t('unit')}
            <select
              aria-label={t('unit')}
              value={unit}
              onChange={(e) => {
                const u = (e.currentTarget as HTMLSelectElement).value;
                // Keep the same weight when switching to grams; start at 1 for a measure.
                setQtyText(numText(u === GRAMS ? (valid ? g : 100) : 1));
                setUnit(u);
              }}
            >
              <option value={GRAMS}>g</option>
              {servings.map((s) => (
                <option key={s.name} value={s.name}>
                  {unitLabel(s.name)} (≈ {fmtAmount(s.g)} g)
                </option>
              ))}
            </select>
          </label>
        </div>
        <div class="chips">
          {/* A food logged before, in its usual measure: multiples of the usual amount. */}
          {multiples
            ? MULTIPLES.map((m) => {
                const q = Math.round(init.qty * m * 100) / 100;
                const label = `${m === 0.5 ? '½' : m === 1.5 ? '1½' : m}×`;
                return (
                  <button
                    type="button"
                    class={qty === q ? 'chip on' : 'chip'}
                    key={m}
                    aria-label={`${label} = ${fmtAmount(q)} ${unit === GRAMS ? 'g' : unitLabel(unit)}`}
                    onClick={() => setQtyText(numText(q))}
                  >
                    {label}
                  </button>
                );
              })
            : unit === GRAMS
            ? QUICK_GRAMS.map((q) => (
                <button type="button" class="chip" key={q} onClick={() => setQtyText(String(q))}>
                  {q} g
                </button>
              ))
            : QUICK_QTY.map((q) => (
                <button type="button" class="chip" key={q} onClick={() => setQtyText(numText(q))}>
                  {q === 0.5 ? '½' : q} {unitLabel(unit, q)}
                </button>
              ))}
          <button type="button" class="link" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {t('addServing')}
          </button>
          {userServings.value.get(ref)?.some((s) => s.name === unit) && (
            <button
              type="button"
              class="link"
              onClick={() => {
                // The same weight, in grams.
                setQtyText(numText(valid ? g : 100));
                setUnit(GRAMS);
                void removeServing(ref, unit);
              }}
            >
              {t('removeServing')}
            </button>
          )}
        </div>
        {adding && (
          <ServingForm
            onSave={async (s) => {
              await addServing(ref, s);
              setUnit(s.name);
              setQtyText('1');
              setAdding(false);
            }}
          />
        )}
        {/* Chosen in the search, the meal is said in the title (M78); asked for here without one (a suggestion), or to move an entry. */}
        {(entry || (!props.meal && !props.ingredient)) && (
          <div class="row">
            <label>
              {t('meal')}
              <select value={meal} onChange={(e) => setMeal((e.currentTarget as HTMLSelectElement).value as Meal)}>
                {MEALS.map((m) => (
                  <option key={m} value={m}>
                    {t(m)}
                  </option>
                ))}
              </select>
            </label>
            {entry && (
              <label>
                {t('date')}
                <input
                  type="date"
                  value={day}
                  required
                  onChange={(e) => setDay((e.currentTarget as HTMLInputElement).value || day)}
                />
              </label>
            )}
          </div>
        )}
        <p class="num preview">
          {unit !== GRAMS && valid && `≈ ${fmtAmount(g)} g · `}
          {fmt(amounts[NUTRIENT_INDEX.kcal])} kcal
          {/* A tablet has no "per 100 g". */}
          {!supplementRefs.value.has(ref) && ` · ${fmt(value(per100g, 'kcal'))} kcal / 100 g`}
        </p>
        {/* The button before the preview (M67): reachable on a small phone without scrolling past it. */}
        <div class="actions">
          <button type="submit" class="btn primary" disabled={!valid}>
            {props.forTemplate ? (props.ingredientIndex != null ? t('save') : t('addToSavedMeal')) : props.ingredient ? t('addToRecipe') : entry ? t('save') : t('add')}
          </button>
        </div>
        {/* "What if" for a new diary entry (lazy; can be switched off in Settings). */}
        {!entry && !props.ingredient && !settings.value.whatIfOff && valid && <whatIf.Lazy per100g={per100g} grams={g} />}
        {entry && (
          <div class="actions">
            <button type="button" class="btn" onClick={() => open({ kind: 'search', meal, replaceEntryId: entry.id })}>
              {t('changeFood')}
            </button>
            <button
              type="button"
              class="btn danger"
              onClick={async () => {
                // Gone at once, with a way back (M64) instead of a question first.
                const removed = await removeEntry(entry.id);
                back();
                showToast(t('toastRemoved').replace('{name}', foodName(food, lang.value)), () => restoreEntries(removed));
              }}
            >
              {t('remove')}
            </button>
          </div>
        )}
        {/* A food's price lives here (M42): the diary shows only meal totals. */}
        {settings.value.costs && !ref.startsWith('recipe:') && !props.ingredient && <FoodPrice foodRef={ref} />}
        {isCustom && (
          <button type="button" class="btn wide" onClick={() => open({ kind: 'editFood', ref })}>
            {t('editFood')}
          </button>
        )}
        {/* A food to correct or complete (M55): most of all scanned products, which lack most vitamins. */}
        {!isCustom && !entry && !props.ingredient && !ref.startsWith('recipe:') && (
          <button type="button" class="btn wide" onClick={() => open({ kind: 'editFood', from: ref, meal, stay: props.stay })}>
            {t('copyToCustom')}
          </button>
        )}
        {/* One meal's version of a recipe (M50): its ingredients, each then changed like any entry. */}
        {entry && ref.startsWith('recipe:') && recipes.value.some((r) => r.ref === ref) && (
          splitAsk ? (
            // In-app question instead of the browser's confirm() (M73); Ångra follows in a toast.
            <div class="confirm-row" role="group" aria-label={t('splitRecipe')}>
              <span>
                {t(changedSince(entry.snap, recipes.value.find((x) => x.ref === ref)?.per100g ?? []) ? 'splitConfirmChanged' : 'splitConfirm').replace('{name}', foodName(food, lang.value))}
              </span>
              <div class="row">
                <button
                  type="button"
                  class="btn small danger"
                  onClick={async () => {
                    if (busy.current) return;
                    busy.current = true;
                    try {
                      if (await splitEntry(entry.id)) back();
                    } finally {
                      busy.current = false;
                      setSplitAsk(false);
                    }
                  }}
                >
                  {t('splitDo')}
                </button>
                <button type="button" class="btn small" onClick={() => setSplitAsk(false)}>
                  {t('splitNo')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" class="btn wide" onClick={() => setSplitAsk(true)}>
              {t('splitRecipe')}
            </button>
          )
        )}
        {ref.startsWith('recipe:') && !props.ingredient && (
          <div class="actions">
            <button type="button" class="btn wide" onClick={() => open({ kind: 'recipe', ref })}>
              {t('editRecipe')}
            </button>
            <button
              type="button"
              class="btn danger"
              onClick={async () => {
                await deleteRecipe(ref);
                back();
              }}
            >
              {t('deleteRecipe')}
            </button>
          </div>
        )}
      </form>

      <div class="pad">
        <h3>
          {t('nutrientsForAmount')} ({fmtAmount(valid ? g : 0)} g)
        </h3>
        <NutrientGroups amounts={amounts} known={per100g.map((v) => v != null)} />
        <p class="muted small">
          {isCustom
            ? t('sourceCustom')
            : ref.startsWith('recipe:')
              ? t('sourceRecipe')
              : ref.startsWith('off:')
                ? `${t('sourceOff')} ${ref.slice(4)}.`
                : ref.startsWith('usda:')
                  ? t('sourceUsda')
                  : t('sourceSlv')}
        </p>
        {/* Links to fix data need the network: hidden offline (no listener — re-checked on render). */}
        {!navigator.onLine ? null : ref.startsWith('off:') ? (
          <p class="small">
            <a href={offProductUrl(ref.slice(4))} target="_blank" rel="noopener noreferrer">
              {t('offFix')}
            </a>
          </p>
        ) : food && databaseOf(ref) ? (
          <p class="small">
            <a href={reportUrl(ref, food.sv, food.en)} target="_blank" rel="noopener noreferrer">
              {t('reportError')}
            </a>
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}

/** Inline form for a custom measure, e.g. "min skål" = 300 g. Not a <form>: it sits inside one. */
function ServingForm({ onSave }: { onSave: (s: { name: string; g: number }) => void }) {
  const [name, setName] = useState('');
  const [grams, setGrams] = useState('');
  const g = parseNum(grams);
  const ok = name.trim() !== '' && name.trim().length <= 50 && g > 0 && g < 100000;
  return (
    <div class="row serving-form">
      <label>
        {t('servingName')}
        <input type="text" value={name} placeholder={t('servingNameHint')} maxLength={50} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
      </label>
      <label>
        {t('servingGrams')}
        <input type="text" inputMode="decimal" value={grams} onInput={(e) => setGrams((e.currentTarget as HTMLInputElement).value)} />
      </label>
      <button type="button" class="btn" disabled={!ok} onClick={() => ok && onSave({ name: name.trim(), g })}>
        {t('save')}
      </button>
    </div>
  );
}

/** "Pris: ~21 kr/kg (typpris) · Ändra" — the food's price per kg, own or typical; opens the price form. */
function FoodPrice({ foodRef }: { foodRef: string }) {
  useEffect(() => void ensurePriceBook(), []);
  const book = priceBook.value;
  if (!book) return null;
  const own = book.own.get(foodRef);
  const kr = own ?? book.typical.get(foodRef);
  return (
    <p class="small food-price">
      {kr != null ? t('foodPrice').replace('{kr}', fmt(kr, 1)).replace('{source}', t(own != null ? 'priceOwn' : 'priceTypical')) : t('foodPriceNone')}{' '}
      <button type="button" class="link inline" onClick={() => open({ kind: 'price', ref: foodRef })}>
        {t(kr != null ? 'foodPriceEdit' : 'foodPriceAdd')}
      </button>
    </p>
  );
}
