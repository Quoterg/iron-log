import { useEffect, useState } from 'preact/hooks';
import { addDays, isoDate, MEALS, type Meal } from '../lib/db';
import { fmt, fmtAmount, lang, t, unitLabel } from '../lib/i18n';
import { foodName, value } from '../lib/nutrients';
import { closeAll } from '../nav';
import { copyEntries, date, ensureFoods, entries, foods, loadDay } from '../state';
import { Sheet } from './Sheet';

/** Copy the shown day's entries, or one meal's, to another date (and meal). Each entry can be left out. */
export function CopySheet({ meal }: { meal?: Meal }) {
  const today = isoDate(new Date());
  // Copying today's food usually means "same again tomorrow"; from another day, "to today".
  const [toDate, setToDate] = useState(date.value === today ? addDays(today, 1) : today);
  const [toMeal, setToMeal] = useState<Meal | ''>(meal ?? '');
  const source = entries.value.filter((e) => !meal || e.meal === meal);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const chosen = source.filter((e) => !off.has(e.id));
  useEffect(() => void ensureFoods(source.map((e) => e.foodRef)), []);

  const kcal = chosen.reduce((s, e) => {
    const f = foods.value.get(e.foodRef);
    return s + (f ? (value(e.snap ?? f.per100g, 'kcal') * e.grams) / 100 : 0);
  }, 0);
  const toggle = (id: string) => {
    const next = new Set(off);
    if (!next.delete(id)) next.add(id);
    setOff(next);
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!chosen.length) return;
    await copyEntries({ fromMeal: meal, only: new Set(chosen.map((c) => c.id)), toDate, toMeal: toMeal || undefined });
    closeAll();
    await loadDay(toDate); // show the result
  };

  return (
    <Sheet title={meal ? `${t('copyMeal')}: ${t(meal)}` : t('copyDay')}>
      <form class="pad form" onSubmit={submit}>
        <ul class="entries">
          {source.map((e) => {
            const f = foods.value.get(e.foodRef);
            return (
              <li key={e.id}>
                <label class="entry">
                  <input type="checkbox" checked={!off.has(e.id)} onChange={() => toggle(e.id)} />
                  <span class="entry-name">{f ? foodName(f, lang.value) : '…'}</span>
                  <span class="num muted">{e.unit && e.qty ? `${fmtAmount(e.qty)} ${unitLabel(e.unit)}` : `${fmtAmount(e.grams)} g`}</span>
                </label>
              </li>
            );
          })}
        </ul>
        <label>
          {t('toDate')}
          <input type="date" value={toDate} required onChange={(e) => setToDate((e.currentTarget as HTMLInputElement).value || toDate)} />
        </label>
        {toDate !== today && (
          <button type="button" class="chip" onClick={() => setToDate(today)}>
            {t('today')}
          </button>
        )}
        <label>
          {t('toMeal')}
          <select value={toMeal} onChange={(e) => setToMeal((e.currentTarget as HTMLSelectElement).value as Meal | '')}>
            {!meal && <option value="">{t('sameMeal')}</option>}
            {MEALS.map((m) => (
              <option key={m} value={m}>
                {t(m)}
              </option>
            ))}
          </select>
        </label>
        <div class="actions">
          <button type="submit" class="btn primary" disabled={!chosen.length}>
            {t('copyN').replace('{n}', String(chosen.length)).replace('{kcal}', fmt(kcal))}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

export default CopySheet;
