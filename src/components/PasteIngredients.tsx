import { useEffect, useRef, useState } from 'preact/hooks';
import { searchFoods } from '../lib/foods';
import { amountText, fmt, lang, t } from '../lib/i18n';
import { foodName, value, type Food } from '../lib/nutrients';
import { amountFor, foodFor, parseIngredientLines, type PastedAmount, type PastedLine } from '../lib/recipe-paste';
import type { Ingredient } from '../lib/recipes';
import { servingsFor } from '../lib/servings';
import { foods, userServings } from '../state';

interface Found {
  line: PastedLine;
  food?: Food;
  amount?: PastedAmount;
}

async function find(line: PastedLine): Promise<Found> {
  const hits = await Promise.all(line.queries.map((q) => searchFoods(q, lang.value, 'recipe:')));
  const food = foodFor(line, [...new Map(hits.flat().map((f) => [f.ref, f])).values()]);
  return food ? { line, food, amount: amountFor(line, servingsFor(food, userServings.value.get(food.ref))) } : { line };
}

/**
 * Paste a recipe's ingredient list (M56): each line is matched to a food as you type or paste, shown
 * with the amount it becomes, and only the ticked ones are added. All on the device.
 */
export function PasteIngredients({ onAdd }: { onAdd: (list: Ingredient[]) => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  // By the line's text, so correcting one line keeps what was unticked on the others.
  const [off, setOff] = useState<Set<string>>(new Set());
  /** What each line became: an edit searches only the changed line. */
  const known = useRef(new Map<string, Promise<Found>>());
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);

  useEffect(() => {
    let live = true;
    const h = setTimeout(async () => {
      const list = await Promise.all(
        parseIngredientLines(text).slice(0, 50).map((line) => {
          let f = known.current.get(line.text);
          if (!f) {
            known.current.set(line.text, (f = find(line)));
            f.catch(() => known.current.delete(line.text)); // tried again at the next edit
          }
          return f;
        }),
      ).catch(() => null);
      if (!live || !list) return;
      setFound(list);
    }, 250);
    return () => {
      live = false;
      clearTimeout(h);
    };
  }, [text]);

  const chosen = found.filter((f) => f.food && !off.has(f.line.text));
  return (
    <div class="paste">
      <label>
        {t('pasteLabel')}
        <textarea ref={box} rows={5} value={text} placeholder={t('pastePlaceholder')} onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)} />
      </label>
      <ul class="entries">
        {found.map((f, i) => (
          <li key={i} class="shop-row">
            {f.food && f.amount ? (
              <label class="shop-item">
                <input
                  type="checkbox"
                  checked={!off.has(f.line.text)}
                  onChange={() => {
                    const next = new Set(off);
                    if (!next.delete(f.line.text)) next.add(f.line.text);
                    setOff(next);
                  }}
                />
                <span class="entry-name">{foodName(f.food, lang.value)}</span>
                <span class="num muted small">
                  {f.line.text} → {amountText(f.amount)} · {fmt((value(f.food.per100g, 'kcal') * f.amount.grams) / 100)} kcal
                  {f.amount.guess && ` · ${t('pasteGuess')}`}
                </span>
              </label>
            ) : (
              <p class="muted small">{t('pasteMissed').replace('{line}', f.line.text)}</p>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        class="btn wide"
        disabled={!chosen.length}
        onClick={() => {
          const map = new Map(foods.value);
          for (const f of chosen) map.set(f.food!.ref, f.food!);
          foods.value = map;
          onAdd(chosen.map(({ food, amount: a }) => ({ foodRef: food!.ref, grams: a!.grams, ...(a!.unit && a!.qty ? { unit: a!.unit, qty: a!.qty } : {}) })));
        }}
      >
        {t('pasteAdd').replace('{n}', String(chosen.length))}
      </button>
    </div>
  );
}
