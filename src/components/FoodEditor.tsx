import { useState } from 'preact/hooks';
import type { Meal } from '../lib/db';
import { decimalComma, lang, nutrientName, parseNum, t, unitLabel } from '../lib/i18n';
import { foodName, NUTRIENTS } from '../lib/nutrients';
import { shown, toPer100g } from '../lib/per-portion';
import { servingsFor } from '../lib/servings';
import { estimateKcal } from '../lib/totals';
import { back, replaceTop } from '../nav';
import { customFoods, foods, userServings } from '../state';
import { addServing, deleteCustomFood, saveCustomFood } from '../state-later';
import { Sheet } from './Sheet';

/** Shown first; what a nutrition label (EU format) lists. The rest is behind "show all". */
const MAIN = ['kcal', 'fat', 'satFat', 'carbs', 'sugar', 'fibre', 'protein', 'salt'];

/** Create or edit a custom food: values per 100 g, or per portion as on many labels (M55). */
export function FoodEditor(props: { foodRef?: string; from?: string; name?: string; meal?: Meal; stay?: boolean }) {
  const existing = props.foodRef ? customFoods.value.find((f) => f.ref === props.foodRef) : undefined;
  // Made from another food: its values, to complete or correct (a scanned product lacks most vitamins).
  const source = existing ?? (props.from ? foods.value.get(props.from) : undefined);
  const [name, setName] = useState(existing?.sv ?? (source ? `${foodName(source, lang.value)} ${t('ownSuffix')}` : props.name) ?? '');
  // Only what is typed is kept, with what it was typed for; everything else is converted for showing,
  // so switching back and forth never changes a value.
  const [typed, setTyped] = useState<Record<string, { text: string; portion: boolean }>>({});
  const [measure] = useState(() => {
    const own = source && servingsFor(source, userServings.value.get(source.ref))[0];
    return own ?? { name: 'portion', g: 0 };
  });
  const [perPortion, setPerPortion] = useState(false);
  const [weight, setWeight] = useState(measure.g ? toText(measure.g) : '');
  const g = parseNum(weight);
  const weightOk = g > 0 && g < 100000;
  const portionG = weightOk ? g : 0;
  const basisG = perPortion ? portionG : 100;
  // Also back on "per 100 g": a value typed for the portion means nothing without its weight.
  const needsWeight = perPortion || Object.values(typed).some((x) => x.portion && x.text.trim() !== '');
  const vals = Object.fromEntries(
    NUTRIENTS.map((n, i) => {
      const x = typed[n.key];
      if (x?.portion === perPortion) return [n.key, x.text];
      const v = x ? parseNum(x.text) : source?.per100g[i];
      // Something typed that is no number is shown as it is, to be corrected.
      if (x && !(v! >= 0)) return [n.key, x.text];
      const from = x?.portion ? portionG : 100;
      return [n.key, v == null || !basisG || !from ? '' : toText(shown(v, from, basisG))];
    }),
  );
  const [showAll, setShowAll] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const parsed = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, parseNum(v)]));
  const invalid = (k: string) => vals[k].trim() !== '' && !(parsed[k] >= 0);
  const num = (k: string) => (parsed[k] >= 0 ? parsed[k] : 0);
  const kcalEstimate = estimateKcal(num('protein'), num('carbs'), num('fat'), num('fibre'), num('alcohol'));
  const nameMissing = !name.trim();
  const hasErrors = nameMissing || NUTRIENTS.some((n) => invalid(n.key)) || (needsWeight && !weightOk);

  const save = async (e: Event) => {
    e.preventDefault();
    setSubmitted(true);
    if (hasErrors) return;
    const entered = Object.fromEntries(
      Object.entries(typed).map(([k, x]) => [k, { v: x.text.trim() === '' ? null : parseNum(x.text), g: x.portion ? g : 100 }]),
    );
    // An empty energy field shows the estimate from the macros: that is what is saved.
    if (vals.kcal.trim() === '') entered.kcal = { v: kcalEstimate, g: basisG };
    const per100g = toPer100g(NUTRIENTS.map((n) => n.key), entered, source?.per100g);
    const ref = await saveCustomFood({ ref: existing?.ref, name, per100g });
    // The portion is a measure to log with, and a copy keeps the one its food had.
    if (perPortion || (props.from && measure.g)) await addServing(ref, { name: measure.name, g: perPortion ? g : measure.g });
    // Coming from "create" in a meal's search: continue to choosing the amount.
    if (!existing && props.meal) replaceTop({ kind: 'food', ref, meal: props.meal, stay: props.stay });
    else back();
  };

  const field = (key: string) => {
    const n = NUTRIENTS.find((x) => x.key === key)!;
    return (
      <label key={key} class={invalid(key) ? 'field error' : 'field'}>
        <span>
          {nutrientName(n)} ({n.unit})
        </span>
        <input
          type="text"
          inputMode="decimal"
          value={vals[key]}
          placeholder={key === 'kcal' ? String(kcalEstimate) : ''}
          aria-invalid={invalid(key)}
          onInput={(e) => setTyped({ ...typed, [key]: { text: (e.currentTarget as HTMLInputElement).value, portion: perPortion } })}
        />
      </label>
    );
  };

  return (
    <Sheet title={existing ? t('editFood') : t('createFood')}>
      <form class="pad form" onSubmit={save} noValidate>
        <label class={submitted && nameMissing ? 'field error' : 'field'}>
          <span>{t('name')}</span>
          <input
            type="text"
            value={name}
            autoFocus={!name}
            onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        {submitted && nameMissing && <p class="error-text">{t('nameRequired')}</p>}

        <div class="chips" role="group" aria-label={t('valuesPer')}>
          <button type="button" class={perPortion ? 'chip' : 'chip on'} aria-pressed={!perPortion} onClick={() => setPerPortion(false)}>
            {t('basis100')}
          </button>
          <button type="button" class={perPortion ? 'chip on' : 'chip'} aria-pressed={perPortion} onClick={() => setPerPortion(true)}>
            {measure.name === 'portion' ? t('basisPortion') : `1 ${unitLabel(measure.name)}`}
          </button>
        </div>
        {needsWeight && (
          <label class={submitted && !weightOk ? 'field error' : 'field'}>
            <span>{t('portionWeight')}</span>
            <input type="text" inputMode="decimal" value={weight} aria-invalid={submitted && !weightOk} onInput={(e) => setWeight((e.currentTarget as HTMLInputElement).value)} />
          </label>
        )}
        {/* Said at once: the values can't be converted until the weight is known. */}
        {needsWeight && !weightOk && <p class={submitted ? 'error-text' : 'muted small'}>{t('portionWeightNeeded')}</p>}
        <div class="grid2">{MAIN.map(field)}</div>
        <p class="muted small">{t('kcalHint')}</p>

        {showAll ? (
          <div class="grid2">{NUTRIENTS.filter((n) => !MAIN.includes(n.key)).map((n) => field(n.key))}</div>
        ) : (
          <button type="button" class="btn wide" onClick={() => setShowAll(true)}>
            {t('showAllNutrients')}
          </button>
        )}
        {submitted && NUTRIENTS.some((n) => invalid(n.key)) && <p class="error-text">{t('invalidNumber')}</p>}

        <div class="actions">
          <button type="submit" class="btn primary">
            {t('save')}
          </button>
          {existing && !existing.deleted && (
            <button
              type="button"
              class="btn danger"
              onClick={async () => {
                await deleteCustomFood(existing.ref);
                back();
              }}
            >
              {t('remove')}
            </button>
          )}
        </div>
      </form>
    </Sheet>
  );
}

function toText(v: number | null | undefined): string {
  if (v == null) return '';
  const s = String(v);
  return decimalComma() ? s.replace('.', ',') : s;
}

export default FoodEditor;
