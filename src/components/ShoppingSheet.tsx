import { Icon } from './Icon';
import { Component } from 'preact';
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addDays, entriesBetween, isoDate, newId, type Entry } from '../lib/db';
import { changeShopping, deletePrice, listPrices, listShopping, putPrice } from '../lib/db-later';
import { fmt, lang, parseNum, t } from '../lib/i18n';
import { searchFoods } from '../lib/foods';
import { factorFor, isDish, shopName } from '../lib/shop-name';
import { foodName, type Food, type Serving } from '../lib/nutrients';
import { servingsFor } from '../lib/servings';
import {
  addTo, costList, defaultGrams, expand, gramsOf, krPerKg, MAX_SHOP_ITEMS, sectionOf, SECTIONS, shopAmount, toText,
  type Buyable, type LineCost,
  type Costed, type FoodPrice, type PriceUnit, type Section, type ShopItem,
} from '../lib/shopping';
import { tsh, type ShopKey } from '../lib/strings-shop';
import { ensureFoods, foods, quickRefs, recipes, settings, showToast, supplementRefs, templates, updateSettings, userServings } from '../state';
import { CHAINS, DEFAULT_CHAINS, OFFER_LINES, searchTerm } from '../lib/stores';
import { Sheet } from './Sheet';
import { numText, PriceForm } from './PriceForm';
import { setOwnPrice } from '../lib/cost';
import { typicalPrices } from '../lib/typical-prices';

const SECTION_LABEL: Record<Section, ShopKey> = {
  produce: 'secProduce', bread: 'secBread', dairy: 'secDairy', meat: 'secMeat', dry: 'secDry', frozen: 'secFrozen', other: 'secOther',
};

/** The name to look for in the store (M58): without how the food was cooked, for Livsmedelsverket's Swedish names. */
const buyName = (f: Food): string => {
  if (!f.ref.startsWith('slv:')) return foodName(f, lang.value);
  if (lang.value === 'sv') return shopName(f.sv);
  // Other names still say "boiled": then the amount says what it is.
  return factorFor(f) === 1 ? foodName(f, lang.value) : `${foodName(f, lang.value)} (${tsh('shopAsBought')})`;
};
const foodOf = (ref?: string) => (ref ? foods.value.get(ref) : undefined);
const nameOf = (item: ShopItem) => {
  const f = foodOf(item.foodRef);
  return item.text ?? (f ? buyName(f) : '…');
};
const factorOf = (ref?: string): number => {
  const f = foodOf(ref);
  return f ? factorFor(f) : 1;
};
const keyOf = (f: Food) => (f.ref.startsWith('slv:') ? shopName(f.sv).toLowerCase() : f.ref);
const buyable = (ref: string): Buyable => {
  const f = foodOf(ref);
  return { key: f ? keyOf(f) : ref, factor: factorOf(ref) };
};

const unitsOf = (ref?: string): Serving[] => {
  const f = ref ? foods.value.get(ref) : undefined;
  return f ? servingsFor(f, userServings.value.get(ref!)) : [];
};

function amountOf(item: ShopItem, units: Serving[]): string {
  if (!item.foodRef || !item.grams) return '';
  const a = shopAmount(item.grams, units, factorOf(item.foodRef));
  return `${fmt(a.qty, a.unit === 'l' || a.unit === 'kg' ? 2 : 0)} ${a.unit}`;
}

interface LineProps {
  item: ShopItem;
  name: string;
  units: Serving[];
  cost: LineCost | null;
  /** The food's remembered price (kr/kg), shown in the editor. */
  price?: FoodPrice;
  /** Its typical price (kr/kg, M33), when food costs are on: shown in the editor as a hint. */
  typical?: number;
  share?: number;
  /** Offer links for this line (the biggest items; M31). */
  offers?: { name: string; href: string }[];
  onSave: (changed: ShopItem[], removed?: string[]) => void;
  onPrice: (p: FoodPrice) => void;
  onClearPrice: (foodRef: string) => void;
}

/** One line: tick, name, amount and cost; the dots open the rest (amount, price, remove). */
function Line(props: LineProps) {
  const { item: i, name, units, cost } = props;
  const [editing, setEditing] = useState(false);

  const savePrice = (n: number, unit: PriceUnit) => {
    if (i.foodRef) {
      const k = krPerKg(n, unit, units, factorOf(i.foodRef));
      if (k) props.onPrice({ foodRef: i.foodRef, krPerKg: k, updatedAt: Date.now() });
    } else props.onSave([{ ...i, kr: n, updatedAt: Date.now() }]);
    setEditing(false);
  };
  const clearPrice = () => {
    if (i.foodRef) props.onClearPrice(i.foodRef);
    else {
      const { kr: _kr, ...rest } = i;
      props.onSave([{ ...rest, updatedAt: Date.now() }]);
    }
    setEditing(false);
  };

  const amount = i.foodRef && i.grams ? shopAmount(i.grams, units, factorOf(i.foodRef)) : null;

  return (
    <li class="shop-line">
      <div class="shop-row">
        <label class={i.checked ? 'shop-item done' : 'shop-item'}>
          <input type="checkbox" checked={!!i.checked} onChange={() => props.onSave([{ ...i, checked: !i.checked, updatedAt: Date.now() }])} />
          <span class="entry-name">{name}</span>
          <span class="num muted small">
            {amountOf(i, units)}
            {cost && `${amount ? ' · ' : ''}${cost.typical ? '≈' : cost.estimated ? '~' : ''}${fmt(cost.kr)} kr`}
            {props.share != null && cost && ` · ${fmt(props.share * 100)} %`}
          </span>
        </label>
        <button type="button" class="btn icon quiet" aria-label={tsh('shopEdit').replace('{name}', name)} aria-expanded={editing} onClick={() => setEditing(!editing)}>
          <Icon name="more" size={20} />
        </button>
      </div>
      {props.offers && props.offers.length > 0 && (
        <p class="offer-links small">
          <span class="muted">{tsh('shopOffers')}</span>
          {props.offers.map((o) => (
            <a key={o.name} class="chip" href={o.href} target="_blank" rel="noopener noreferrer">
              {o.name}
            </a>
          ))}
        </p>
      )}
      {editing && (
        <div class="shop-edit">
          {amount && (
            <label>
              {t('amount')} ({amount.unit})
              <input
                type="text"
                inputMode="decimal"
                value={numText(amount.qty)}
                onChange={(e) => {
                  const el = e.currentTarget as HTMLInputElement;
                  const g = gramsOf(parseNum(el.value), amount.unit, units, factorOf(i.foodRef));
                  if (g > 0 && g < 1e6) props.onSave([{ ...i, grams: Math.round(g * 10) / 10, updatedAt: Date.now() }]);
                  else el.value = numText(amount.qty);
                }}
              />
            </label>
          )}
        {/* Opens with what is stored (a food's price as kr/kg; an own item's price), so it can be checked. */}
        <PriceForm
          units={i.foodRef ? units : null}
          factor={factorOf(i.foodRef)}
          initial={i.foodRef ? (props.price ? numText(props.price.krPerKg / factorOf(i.foodRef)) : '') : i.kr != null ? numText(i.kr) : ''}
          stored={i.foodRef ? !!props.price : i.kr != null}
          typical={props.typical}
          onSave={savePrice}
          onClear={clearPrice}
        />
          <button type="button" class="btn small danger" onClick={() => props.onSave([], [i.id])}>
            {t('remove')}
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * A line that re-renders only when its own data changed (a tick or a price elsewhere doesn't
 * re-render up to 300 lines on an old phone). Callbacks must be stable (useCallback in the sheet).
 */
class PureLine extends Component<LineProps> {
  shouldComponentUpdate(next: LineProps) {
    const a = this.props as unknown as Record<string, unknown>;
    const b = next as unknown as Record<string, unknown>;
    return Object.keys(b).some((k) => a[k] !== b[k]);
  }
  render() {
    return <Line {...this.props} />;
  }
}

/** Add an item by typing: Enter adds it as written; foods it may mean are suggested, with section and price. */
function AddItem({ onText, onFood }: { onText: (text: string) => void; onFood: (f: Food) => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<Food[]>([]);
  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) return setFound([]);
    let live = true;
    const h = setTimeout(() => {
      void searchFoods(q, lang.value, 'recipe:').then((list) => {
        if (!live) return;
        const seen = new Set<string>();
        // From the foods in hand: only the one picked goes into the shared map, which redraws the list.
        setFound(list.filter((f) => !isDish(f.sv) && !seen.has(keyOf(f)) && seen.add(keyOf(f))).slice(0, 4));
      }, () => {});
    }, 120);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [text]);
  return (
    <form
      class="shop-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onText(text.trim().slice(0, 200));
        setText('');
      }}
    >
      <input type="text" value={text} maxLength={200} aria-label={tsh('shopOwnItem')} placeholder={tsh('shopOwnPlaceholder')} onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)} />
      <button type="submit" class="btn" disabled={!text.trim()}>
        {tsh('shopAdd')}
      </button>
      {found.length > 0 && (
        <div class="chips">
          {found.map((f) => (
            <button key={f.ref} type="button" class="chip" onClick={() => (onFood(f), setText(''))}>
              + {buyName(f)}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

/**
 * What was eaten (or is planned) as things to buy, ticked: untick what is at home (M58). Not ticked:
 * dishes from a restaurant or a recipe book, and what is in `onList` (restocking what is already on
 * the list would double it; for planned days the amounts add up).
 */
function Checklist({ entries, onList, onAdd }: { entries: Entry[]; onList: ShopItem[]; onAdd: (l: { foodRef: string; grams: number }[]) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [flipped, setFlipped] = useState<Set<string>>(new Set());
  const rows = useMemo(() => {
    let id = 0;
    const parts = expand(entries, new Map(recipes.value.map((r) => [r.ref, r]))).filter((p) => !quickRefs.value.has(p.foodRef));
    const collator = new Intl.Collator(lang.value);
    return addTo([], parts, 0, () => String(id++), buyable).sort((a, b) => collator.compare(nameOf(a), nameOf(b)));
  }, [entries, foods.value]);
  const there = new Set(onList.filter((i) => i.foodRef && !i.checked).map((i) => buyable(i.foodRef!).key));
  const ticked = (r: ShopItem) => (!there.has(buyable(r.foodRef!).key) && !isDish(foods.value.get(r.foodRef!)?.sv ?? '')) !== flipped.has(r.id);
  const chosen = rows.filter(ticked);
  if (!open)
    return (
      <button type="button" class="btn wide" onClick={() => setOpen(true)}>
        {tsh('shopChoose').replace('{n}', String(rows.length))}
      </button>
    );
  return (
    <>
      <ul class="entries">
        {rows.map((r) => (
          <li key={r.id} class="shop-row">
            <label class="shop-item">
              <input
                type="checkbox"
                checked={ticked(r)}
                onChange={() => {
                  const next = new Set(flipped);
                  if (!next.delete(r.id)) next.add(r.id);
                  setFlipped(next);
                }}
              />
              <span class="entry-name">{nameOf(r)}</span>
              <span class="num muted small">{amountOf(r, unitsOf(r.foodRef))}</span>
            </label>
          </li>
        ))}
      </ul>
      <button
        type="button"
        class="btn wide primary"
        disabled={!chosen.length}
        onClick={() => {
          void onAdd(chosen.map((r) => ({ foodRef: r.foodRef!, grams: r.grams! })));
          setFlipped(new Set());
          setOpen(false);
        }}
      >
        {tsh('shopAddCount').replace('{n}', String(chosen.length))}
      </button>
    </>
  );
}

/**
 * Shopping list (M28, M30): add what you ate this past week, saved meals, recipes or own items;
 * prices from the shelf give an estimated total and the biggest items first; tick off; share.
 */
export default function ShoppingSheet() {
  const [items, setItems] = useState<ShopItem[] | null>(null);
  const [prices, setPrices] = useState<Map<string, FoodPrice>>(new Map());
  // Typical prices (M33): only when food costs are on; loaded after the list is shown.
  const costsOn = !!settings.value.costs;
  const [typical, setTypical] = useState<Map<string, number> | undefined>(undefined);
  useEffect(() => {
    if (!costsOn) return setTypical(undefined);
    let live = true;
    typicalPrices().then((m) => live && setTypical(m), () => {}); // offline before it was cached: own prices only
    return () => {
      live = false;
    };
  }, [costsOn]);
  const [recent, setRecent] = useState<Entry[]>([]);
  const [planned, setPlanned] = useState<Entry[]>([]);
  const [byCostView, setByCostView] = useState(false);
  const [status, setStatus] = useState('');
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    const today = isoDate(new Date());
    void Promise.all([listShopping(), listPrices(), entriesBetween(addDays(today, -6), today), entriesBetween(addDays(today, 1), addDays(today, 7))]).then(
      async ([list, p, past, next]) => {
        const food = (e: Entry) => !supplementRefs.value.has(e.foodRef);
        const [r, n] = [past.filter(food), next.filter(food)];
        // A recipe shows as its ingredients in the checklists: their names are needed, not only the recipe's.
        const eaten = expand([...r, ...n], new Map(recipes.value.map((x) => [x.ref, x])));
        await ensureFoods([...list.flatMap((i) => (i.foodRef ? [i.foodRef] : [])), ...eaten.map((e) => e.foodRef)]);
        if (!live) return;
        setItems(list);
        setPrices(new Map(p.map((x) => [x.foodRef, x])));
        setRecent(r);
        setPlanned(n);
      },
    );
    return () => void (live = false);
  }, []);

  /**
   * Store, then show (on top of the latest list, so quick taps don't overwrite each other). A failed
   * write shows nothing new and says so; the result says whether it worked.
   */
  // Stable (no dependencies: they only use state setters), so lines don't re-render for nothing.
  const save = useCallback(async (changed: ShopItem[], removed: string[] = []): Promise<boolean> => {
    try {
      await changeShopping(changed, removed);
    } catch {
      setStatus(tsh('shopSaveFailed'));
      return false;
    }
    setStatus('');
    setItems((cur) => {
      const byId = new Map((cur ?? []).map((i) => [i.id, i]));
      for (const c of changed) byId.set(c.id, c);
      for (const id of removed) byId.delete(id);
      return [...byId.values()];
    });
    return true;
  }, []);

  /** Remember what a food costs (kr/kg) for every line of it, now and later. */
  const savePrice = useCallback(async (p: FoodPrice) => {
    try {
      await putPrice(p);
    } catch {
      setStatus(tsh('shopSaveFailed'));
      return;
    }
    setPrices((cur) => new Map(cur).set(p.foodRef, p));
    setOwnPrice(p.foodRef, p.krPerKg);
  }, []);

  /** Forget a food's price (a mistyped one shouldn't stay on every future list). */
  const clearPrice = useCallback(async (foodRef: string) => {
    try {
      await deletePrice(foodRef);
    } catch {
      setStatus(tsh('shopSaveFailed'));
      return;
    }
    setOwnPrice(foodRef, null);
    setPrices((cur) => {
      const next = new Map(cur);
      next.delete(foodRef);
      return next;
    });
  }, []);
  const latest = useRef<ShopItem[]>([]);
  latest.current = items ?? [];
  /** Store with a toast and Ångra (M58): the lines come back as they were, newer than the change for sync. */
  const saveUndo = useCallback(async (text: string, changed: ShopItem[], removed: string[] = []) => {
    const before = new Map(latest.current.map((i) => [i.id, i]));
    if (!(await save(changed, removed))) return;
    showToast(text, async () => {
      const now = Date.now();
      const back = [...changed.map((c) => c.id), ...removed].flatMap((id) => (before.has(id) ? [{ ...before.get(id)!, updatedAt: now }] : []));
      await save(back, changed.filter((c) => !before.has(c.id)).map((c) => c.id));
    });
  }, [save]);
  const onSave = useCallback((c: ShopItem[], r?: string[]) => void (r?.length ? saveUndo(tsh('shopRemoved'), c, r) : save(c)), [save, saveUndo]);
  const onPrice = useCallback((p: FoodPrice) => void savePrice(p), [savePrice]);
  const onClearPrice = useCallback((ref: string) => void clearPrice(ref), [clearPrice]);

  /** Room for `n` more lines (the list is kept to MAX_SHOP_ITEMS); says so when full. */
  const room = (n: number) => {
    const ok = (items?.length ?? 0) + n <= MAX_SHOP_ITEMS;
    if (!ok) setStatus(tsh('shopFull').replace('{n}', String(MAX_SHOP_ITEMS)));
    return ok;
  };

  /** Add foods (recipes become their ingredients); a double tap on a slow phone adds once. */
  const add = async (list: { foodRef: string; grams: number }[]) => {
    if (busy.current) return;
    busy.current = true;
    try {
      // Quick entries (M47) are energy without a food: nothing to buy.
      const parts = expand(list, new Map(recipes.value.map((r) => [r.ref, r]))).filter((p) => !quickRefs.value.has(p.foodRef));
      await ensureFoods(parts.map((p) => p.foodRef));
      const changed = addTo(items ?? [], parts, Date.now(), newId, buyable);
      const fresh = changed.filter((c) => !items?.some((i) => i.id === c.id)).length;
      if (!room(fresh)) return;
      await saveUndo(tsh('shopAdded'), changed);
    } finally {
      busy.current = false;
    }
  };

  // Name, measures and section of each line worked out once per change (not per render and section).
  const info = useMemo(() => {
    const m = new Map<string, { name: string; units: Serving[]; section: Section }>();
    for (const i of items ?? []) {
      const name = nameOf(i);
      m.set(i.id, { name, units: unitsOf(i.foodRef), section: sectionOf(i.text ?? name) });
    }
    return m;
  }, [items, foods.value, userServings.value, lang.value]);
  const groups = useMemo(() => {
    const collator = new Intl.Collator(lang.value);
    return SECTIONS.map((section) => ({
      section,
      list: (items ?? [])
        .filter((i) => info.get(i.id)!.section === section)
        .sort((a, b) => Number(!!a.checked) - Number(!!b.checked) || collator.compare(info.get(a.id)!.name, info.get(b.id)!.name)),
    })).filter((g) => g.list.length);
  }, [items, info]);
  // Every line's cost once per change: the total, the ranking and each line's figure.
  const costs = useMemo(() => (items ? costList(items, prices, typical) : null), [items, prices, typical]);
  const costOf = useMemo(() => new Map((costs?.ranked ?? []).map((c) => [c.item.id, c])), [costs]);
  const ranked: Costed[] = byCostView ? (costs?.ranked ?? []) : [];

  // Offer links (M31): the user's chains, for the most expensive priced lines still to buy. Built
  // once per change so lines keep the same arrays (and don't re-render for nothing).
  const chosen = settings.value.chains ?? DEFAULT_CHAINS;
  const offersById = useMemo(() => {
    const chains = CHAINS.filter((c) => chosen.includes(c.id));
    const m = new Map<string, { name: string; href: string }[]>();
    if (!chains.length) return m;
    for (const c of (costs?.ranked ?? []).filter((r) => r.cost && !r.item.checked).slice(0, OFFER_LINES)) {
      const term = searchTerm(info.get(c.item.id)?.name ?? '', !!c.item.text);
      m.set(c.item.id, chains.map((ch) => ({ name: ch.name, href: ch.url(term) })));
    }
    return m;
  }, [costs, info, chosen]);
  const toggleChain = (id: string) =>
    void updateSettings({ chains: CHAINS.map((c) => c.id).filter((x) => (x === id ? !chosen.includes(id) : chosen.includes(x))) });

  const share = async () => {
    const text = toText(
      t('shoppingList'),
      groups.map((g) => ({
        title: tsh(SECTION_LABEL[g.section]),
        lines: g.list.filter((i) => !i.checked).map((i) => `${info.get(i.id)!.name} ${amountOf(i, info.get(i.id)!.units)}`.trim()),
      })),
    );
    try {
      if (navigator.share) await navigator.share({ title: t('shoppingList'), text });
      else {
        await navigator.clipboard.writeText(text);
        setStatus(tsh('shopCopied'));
      }
    } catch {
      // Cancelled by the user, or no clipboard access: nothing to do.
    }
  };

  const line = (i: ShopItem, share?: number) => (
    <PureLine
      key={i.id}
      item={i}
      name={info.get(i.id)!.name}
      units={info.get(i.id)!.units}
      cost={costOf.get(i.id)?.cost ?? null}
      price={i.foodRef ? prices.get(i.foodRef) : undefined}
      typical={i.foodRef ? typical?.get(i.foodRef) : undefined}
      share={share}
      offers={byCostView ? offersById.get(i.id) : undefined}
      onSave={onSave}
      onPrice={onPrice}
      onClearPrice={onClearPrice}
    />
  );
  const liveTemplates = templates.value;
  const liveRecipes = recipes.value.filter((r) => !r.deleted);

  return (
    <Sheet title={t('shoppingList')}>
      <div class="pad shopping">
        {items && (
          <AddItem
            onText={(text) => room(1) && void saveUndo(tsh('shopAdded'), [{ id: newId(), text, updatedAt: Date.now() }])}
            onFood={(f) => {
              foods.value = new Map(foods.value).set(f.ref, f);
              void add([{ foodRef: f.ref, grams: defaultGrams(unitsOf(f.ref), factorOf(f.ref)) }]);
            }}
          />
        )}
        {!items ? (
          <p class="muted">{t('loading')}</p>
        ) : items.length === 0 ? (
          <p class="muted">{tsh('shopEmpty')}</p>
        ) : (
          <>
            <div class="chips" role="group" aria-label={tsh('shopView')}>
              <button type="button" class={byCostView ? 'chip' : 'chip on'} aria-pressed={!byCostView} onClick={() => setByCostView(false)}>
                {tsh('shopViewSections')}
              </button>
              <button type="button" class={byCostView ? 'chip on' : 'chip'} aria-pressed={byCostView} onClick={() => setByCostView(true)}>
                {tsh('shopViewCost')}
              </button>
            </div>
            {costs && costs.total > 0 && (
              <p class="shop-total">
                <span class="num">{tsh('shopTotal').replace('{kr}', fmt(costs.total))}</span>
                {costs.typicalKr > 0 && <span class="muted small"> · {tsh('shopTotalTypical').replace('{kr}', fmt(costs.typicalKr))}</span>}
                {costs.missing > 0 && <span class="muted small"> · {tsh('shopNoPrice').replace('{n}', String(costs.missing))}</span>}
              </p>
            )}
            {byCostView ? (
              <section class="card">
                <ul class="entries">{ranked.map((r) => line(r.item, r.share))}</ul>
                <p class="muted small">{tsh('shopCostNote')}</p>
                <h3 class="suggest-sub">{tsh('shopMyStores')}</h3>
                <div class="chips">
                  {CHAINS.map((c) => (
                    <button key={c.id} type="button" class={chosen.includes(c.id) ? 'chip on' : 'chip'} aria-pressed={chosen.includes(c.id)} onClick={() => toggleChain(c.id)}>
                      {c.name}
                    </button>
                  ))}
                </div>
                <p class="muted small">{tsh(chosen.length ? 'shopOffersNote' : 'shopNoStores')}</p>
              </section>
            ) : (
              groups.map((g) => (
                <section class="card" key={g.section}>
                  <h2>{tsh(SECTION_LABEL[g.section])}</h2>
                  <ul class="entries">{g.list.map((i) => line(i))}</ul>
                </section>
              ))
            )}
            <div class="actions">
              <button type="button" class="btn primary" onClick={() => void share()}>
                {tsh('shopShare')}
              </button>
            </div>
            <div class="links">
              {items.some((i) => i.checked) && (
                <button type="button" class="link" onClick={() => void saveUndo(tsh('shopRemoved'), [], items.filter((i) => i.checked).map((i) => i.id))}>
                  {tsh('shopClearChecked')}
                </button>
              )}
              <button type="button" class="link" onClick={() => void saveUndo(tsh('shopEmptied'), [], items.map((i) => i.id))}>
                {tsh('shopClearAll')}
              </button>
            </div>
          </>
        )}
        {status && (
          <p class="small" role="status">
            {status}
          </p>
        )}

        <section class="card">
          <h2>{tsh('shopAddTitle')}</h2>
          {/* What was eaten this past week: the usual way to restock. */}
          <h3 class="suggest-sub">{tsh('shopLastWeek')}</h3>
          {recent.length ? (
            <Checklist entries={recent} onList={items ?? []} onAdd={add} />
          ) : (
            <p class="muted small">{tsh('shopNoLastWeek')}</p>
          )}
          {planned.length > 0 && (
            <>
              <h3 class="suggest-sub">{tsh('shopPlanned')}</h3>
              <Checklist entries={planned} onList={[]} onAdd={add} />
            </>
          )}

          {liveTemplates.length > 0 && <h3 class="suggest-sub">{tsh('shopSavedMeals')}</h3>}
          <ul class="entries">
            {liveTemplates.map((m) => (
              <li key={m.id} class="ingredient">
                <span class="entry entry-static">
                  <span class="entry-name">{m.name}</span>
                </span>
                <button type="button" class="btn icon" aria-label={`${tsh('shopAdd')}: ${m.name}`} onClick={() => void add(m.items)}>
                  <Icon name="plus" size={22} />
                </button>
              </li>
            ))}
          </ul>

          {liveRecipes.length > 0 && <h3 class="suggest-sub">{tsh('shopRecipes')}</h3>}
          <ul class="entries">
            {liveRecipes.map((r) => (
              <li key={r.ref} class="ingredient">
                <span class="entry entry-static">
                  <span class="entry-name">{r.name}</span>
                </span>
                <button type="button" class="btn icon" aria-label={`${tsh('shopAdd')}: ${r.name}`} onClick={() => void add(r.ingredients.map((i) => ({ foodRef: i.foodRef, grams: i.grams })))}>
                  <Icon name="plus" size={22} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
