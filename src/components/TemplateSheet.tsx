import { useEffect, useRef, useState } from 'preact/hooks';
import { MAX_TEMPLATE_ITEMS } from '../lib/templates';
import type { Meal } from '../lib/db';
import { fmt, fmtAmount, lang, t, unitLabel } from '../lib/i18n';
import { foodName, value } from '../lib/nutrients';
import { itemsFromEntries, MAX_TEMPLATE_NAME, suggestName, type TemplateItem } from '../lib/templates';
import { back, open } from '../nav';
import { deleteTemplate, ensureFoods, entries, foods, saveTemplate, supplementRefs, templateDraft, templates } from '../state';
import { Sheet } from './Sheet';

/** Save the foods of a logged meal as a saved meal (`meal`), or rename/trim/delete one (`id`). */
export default function TemplateSheet({ meal, id, create }: { meal?: Meal; id?: string; create?: boolean }) {
  const existing = id ? templates.value.find((m) => m.id === id) : undefined;
  // The items live in a signal: the add-food sheets stacked on top of this one append to it.
  useState(() => {
    templateDraft.value = existing
      ? existing.items
      : create
        ? []
        : itemsFromEntries(entries.value.filter((e) => e.meal === meal && !supplementRefs.value.has(e.foodRef)));
  });
  const items: TemplateItem[] = templateDraft.value ?? [];
  const setItems = (list: TemplateItem[]) => (templateDraft.value = list);
  useEffect(() => () => void (templateDraft.value = null), []);
  const nameOf = (ref: string) => {
    const f = foods.value.get(ref);
    return f ? foodName(f, lang.value) : '…';
  };
  const [name, setName] = useState(() => existing?.name ?? suggestName(items.map((i) => nameOf(i.foodRef))));
  const busy = useRef(false);

  const refsKey = items.map((i) => i.foodRef).join();
  useEffect(() => void ensureFoods(items.map((i) => i.foodRef)), [refsKey]);

  const kcal = items.reduce((s, i) => {
    const f = foods.value.get(i.foodRef);
    return s + (f ? (value(f.per100g, 'kcal') * i.grams) / 100 : 0);
  }, 0);
  const ok = name.trim() !== '' && items.length > 0;

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!ok || busy.current) return;
    busy.current = true;
    try {
      await saveTemplate({ id: existing?.id, name, items });
      back();
    } finally {
      busy.current = false;
    }
  };

  if (id && !existing) return <Sheet title={t('savedMeal')}>{null}</Sheet>;
  return (
    <Sheet title={existing || create ? t('savedMeal') : t('saveAsMeal')}>
      <form class="pad form" onSubmit={submit}>
        <label>
          {t('name')}
          <input type="text" value={name} required maxLength={MAX_TEMPLATE_NAME} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
        </label>
        <ul class="entries">
          {items.map((i, n) => (
            <li key={`${i.foodRef}-${n}`} class="ingredient">
              <button type="button" class="entry" onClick={() => open({ kind: 'food', ref: i.foodRef, ingredient: true, forTemplate: true, ingredientIndex: n })}>
                <span class="entry-name">{nameOf(i.foodRef)}</span>
                <span class="num muted">{i.unit && i.qty ? `${fmtAmount(i.qty)} ${unitLabel(i.unit)}` : `${fmtAmount(i.grams)} g`}</span>
              </button>
              <button
                type="button"
                class="btn small"
                aria-label={`${t('remove')} ${nameOf(i.foodRef)}`}
                onClick={() => setItems(items.filter((_, k) => k !== n))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        {items.length >= MAX_TEMPLATE_ITEMS ? (
          <p class="muted small">{t('mealFull').replace('{n}', String(MAX_TEMPLATE_ITEMS))}</p>
        ) : (
          <button type="button" class="btn wide" onClick={() => open({ kind: 'search', meal: meal ?? 'breakfast', forTemplate: true })}>
            + {t('addFoodToMeal')}
          </button>
        )}
        <p class="num muted">{fmt(kcal)} kcal</p>
        <div class="actions">
          <button type="submit" class="btn primary" disabled={!ok}>
            {t('save')}
          </button>
        </div>
        {existing && (
          <div class="actions">
            <button
              type="button"
              class="btn danger"
              onClick={async () => {
                if (busy.current || !confirm(t('deleteSavedMealConfirm').replace('{name}', existing.name))) return;
                busy.current = true;
                try {
                  await deleteTemplate(existing.id);
                  back();
                } finally {
                  busy.current = false;
                }
              }}
            >
              {t('remove')}
            </button>
          </div>
        )}
      </form>
    </Sheet>
  );
}
