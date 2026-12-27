import { Icon } from './Icon';
import { useEffect, useState } from 'preact/hooks';
import { amountText, fmt, fmtAmount, lang, nutrientName } from '../lib/i18n';
import { foodName, NUTRIENT_INDEX, NUTRIENTS, type Food } from '../lib/nutrients';
import type { Gap } from '../lib/report';
import { usualAmount, type LoggedAmount } from '../lib/servings';
import { isDish } from '../lib/shop-name';
import { tg } from '../lib/strings-suggest';
import { gapFoods, swapFor, swapTargets, unitOf, type Candidate, type Care, type GapFood, type Swap } from '../lib/suggest';
import { everydayFoods } from '../lib/top';
import { open } from '../nav';
import { activeSources, ensureFoods, foods, settings, supplementRefs, targets, updateSettings, usage } from '../state';

export interface GapHelp {
  key: string;
  amount: number;
  target: number;
  foods: GapFood[];
}

/** The user's food usage (logged at least twice, not supplements), most used first. */
function ownUsage() {
  return [...usage.value.values()]
    .filter((u) => u.count >= 2 && u.lastUsed > 0 && !supplementRefs.value.has(u.foodRef))
    .sort((a, b) => b.count - a.count)
    .slice(0, 80);
}

/** The user's foods with their usual portion (foods must be loaded: see build). */
export function ownFoods(): { food: Food; grams: number; amount: LoggedAmount; count: number }[] {
  return ownUsage().flatMap((u) => {
    const food = foods.value.get(u.foodRef);
    const amount = usualAmount(u);
    return food ? [{ food, grams: amount.grams, amount, count: u.count }] : [];
  });
}

/** Ordinary groceries rich in `key` per kcal (precomputed, with a portion; M74), unloaded rows. */
export const staples = (key: string) => everydayFoods(key, ['slv']).catch(() => []);

/** Shortfalls helped at once, largest first, and foods for each. */
const GAPS = 3;
const FOODS = 2;

/** What the profile says about who the food is for (see `suitable`). */
const care = (): Care => {
  const s = settings.value.profile.status ?? 'none';
  return { pregnant: s.startsWith('pregnant'), lactating: s === 'lactating' };
};

export async function buildSuggestions(low: Gap[], amounts: number[]): Promise<{ gaps: GapHelp[]; swaps: Swap[] }> {
  const tgt = targets.value;
  const keys = low.slice(0, 5).map((g) => g.key).filter((k) => tgt[k]?.min);
  const rows = new Map(await Promise.all(keys.map(async (k) => [k, await staples(k)] as const)));
  // One load for everything: own foods, everyday foods for each gap, swap alternatives.
  const usageRefs = ownUsage().map((u) => u.foodRef);
  await ensureFoods([...usageRefs, ...[...rows.values()].flat().map((r) => r[0])]);
  const own = ownFoods();
  await ensureFoods(swapTargets(own.filter((o) => o.count >= 3).map((o) => o.food)));

  // Foods the user asked not to be suggested again ("Visa inte", M43).
  const hidden = new Set(settings.value.suggestHidden ?? []);
  const ownCands: Candidate[] = own.filter((o) => !hidden.has(o.food.ref) && !isDish(o.food.sv)).map((o) => ({ food: o.food, portionG: o.grams, unit: o.amount.unit, qty: o.amount.qty, own: true }));
  const who = care();
  const gaps: GapHelp[] = [];
  const used = new Set<string>(); // a food helps once: broccoli for vitamin C isn't repeated for fibre
  // The largest shortfalls that some everyday food can actually help with.
  for (const key of keys) {
    if (gaps.length === GAPS) break;
    const target = tgt[key].min!;
    const amount = amounts[NUTRIENT_INDEX[key]];
    const everyday = (rows.get(key) ?? []).flatMap(([ref, , , , , portionG, unit, qty]) => {
      const food = hidden.has(ref) ? undefined : foods.value.get(ref);
      return food ? [{ food, portionG, unit, qty, own: false }] : [];
    });
    const list = gapFoods(key, target - amount, [...ownCands, ...everyday], FOODS, { ...who, used });
    for (const f of list) used.add(f.ref);
    if (list.length) gaps.push({ key, amount, target, foods: list });
  }
  const swaps = own
    .filter((o) => o.count >= 3)
    .map((o) => {
      const rule = swapTargets([o.food])[0];
      return swapFor(o.food, rule ? foods.value.get(rule) : undefined, o.grams, tgt);
    })
    .filter((s): s is Swap => !!s)
    .slice(0, 3);
  return { gaps, swaps };
}

const name = (ref: string) => {
  const f = foods.value.get(ref);
  return f ? foodName(f, lang.value) : '…';
};
/** The portion shown, which is also what the food opens at. */
const amountOf = (f: GapFood) => ({ grams: f.portionG, unit: f.unit, qty: f.qty });
const nutrient = (key: string) => nutrientName(NUTRIENTS[NUTRIENT_INDEX[key]]);

/**
 * Foods and swaps that help with the period's shortfalls (opt-in; see lib/suggest.ts).
 * `embedded`: inside Näringsämnen's advice card (M43), without a card and heading of its own.
 */
export default function Suggestions({ low, amounts, embedded }: { low: Gap[]; amounts: number[]; embedded?: boolean }) {
  const [data, setData] = useState<{ gaps: GapHelp[]; swaps: Swap[] } | null>(null);
  // Refresh when the gaps, the food sources, pregnancy status or the user's foods change.
  const sv = settings.value;
  const key = [
    low.map((g) => g.key).join(), amounts.join(), activeSources(sv).join(), sv.profile.status ?? '',
    [...usage.value.values()].reduce((n, u) => n + u.count, 0), (sv.suggestHidden ?? []).join(),
  ].join('|');
  useEffect(() => {
    let live = true;
    setData(null);
    void buildSuggestions(low, amounts).then((d) => live && setData(d));
    return () => void (live = false);
  }, [key]);

  const empty = data && !data.swaps.length && !data.gaps.some((g) => g.foods.length);
  const Wrap = embedded ? 'div' : 'section';
  return (
    <Wrap class={embedded ? 'suggest' : 'card suggest'}>
      {!embedded && <h2>{tg('suggestTitle')}</h2>}
      {!data ? (
        <p class="muted small" role="status">{tg('suggestLoading')}</p>
      ) : empty ? (
        <p class="muted small">{tg('suggestNone')}</p>
      ) : (
        <>
          {data.gaps.filter((g) => g.foods.length).map((g) => (
            <div key={g.key} class="suggest-gap">
              <p class="small">
                {tg('gapLine').replace('{name}', nutrient(g.key)).replace('{amount}', fmtAmount(g.amount)).replace('{target}', fmtAmount(g.target)).replace('{unit}', unitOf(g.key))}
              </p>
              <ul class="entries">
                {g.foods.map((f) => (
                  <li key={f.ref} class="ingredient">
                    <button class="result" onClick={() => open({ kind: 'food', ref: f.ref, amount: amountOf(f) })}>
                      <span class="entry-name">
                        {name(f.ref)}
                        {f.own && <> <span class="badge">{tg('gapYouEat')}</span></>}
                      </span>
                      <span class="muted">
                        {tg('gapPortion').replace('{amount}', amountText(amountOf(f))).replace('{pct}', fmt(f.covers * 100))}
                      </span>
                    </button>
                    <button
                      class="btn icon quiet"
                      aria-label={tg('suggestHide').replace('{name}', name(f.ref))}
                      title={tg('suggestHide').replace('{name}', name(f.ref))}
                      onClick={() => void updateSettings({ suggestHidden: [...new Set([...(settings.value.suggestHidden ?? []), f.ref])].slice(-500) })}
                    >
                      <Icon name="close" size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {data.swaps.length > 0 && (
            <>
              <h3 class="suggest-sub">{tg('swapsTitle')}</h3>
              <ul class="entries">
                {data.swaps.map((s) => (
                  <li key={s.from}>
                    <button class="result" onClick={() => open({ kind: 'food', ref: s.to })}>
                      <span class="entry-name">{tg('swapLine').replace('{to}', name(s.to)).replace('{from}', name(s.from))}</span>
                      <span class="muted">
                        {s.changes.map((c) => `${c.delta > 0 ? '+' : '−'}${fmtAmount(Math.abs(c.delta))} ${unitOf(c.key)} ${nutrient(c.key).toLowerCase()}`).join(', ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Wrap>
  );
}
