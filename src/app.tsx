import { Fragment } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { addDays, isoDate, MEALS } from './lib/db';
import { t } from './lib/i18n';
import { dayLabel } from './lib/day-label';
import { mealAt } from './lib/usual';
import { Diary, MarkBar } from './components/Diary';
import { lazyView } from './lazy';
import { Icon } from './components/Icon';
import { goTab, marking, open, opened, stack, top, type Screen } from './nav';
import { onSwipe, slideIn } from './motion';
import { date, entries, loadDay, supplementRefs, toast, updateReady, view, type View } from './state';

const TABS: View[] = ['diary', 'nutrients', 'body', 'settings'];

// Not needed for the first screen: split out and prefetched when idle (main.tsx).
export const settingsView = lazyView(() => import('./components/Settings'));
// The food search: opened by every "Lägg till", so prefetched first when the app is idle.
export const searchView = lazyView(() => import('./components/FoodSearch'));
// Not needed for the first screen either (M39): prefetched with the search when idle.
export const foodView = lazyView(() => import('./components/FoodDetail'));
export const nutrientsView = lazyView(() => import('./components/Nutrients'));
export const targetEditorView = lazyView(() => import('./components/TargetEditor'));
export const recipeEditorView = lazyView(() => import('./components/RecipeEditor'));
export const bodyView = lazyView(() => import('./components/BodyView'));

/** Start loading a split-out tab on touch, before the click lands. */
const PREFETCH: Partial<Record<View, () => void>> = {
  settings: () => void settingsView.prefetch(),
  body: () => void bodyView.prefetch(),
};
export const contributorsView = lazyView(() => import('./components/Contributors'));
export const activityView = lazyView(() => import('./components/ActivitySheet'));
export const supplementView = lazyView(() => import('./components/SupplementEditor'));
export const syncView = lazyView(() => import('./components/SyncSheet'));
export const offUploadView = lazyView(() => import('./components/OffUploadSheet'));
export const templateView = lazyView(() => import('./components/TemplateSheet'));
export const checkinView = lazyView(() => import('./components/CheckIn'));
// Not on the first screen (and not small): loaded when opened, prefetched when idle (main.tsx).
export const scanView = lazyView(() => import('./components/ScanSheet'));
export const foodEditorView = lazyView(() => import('./components/FoodEditor'));
export const copyView = lazyView(() => import('./components/CopySheet'));
export const shoppingView = lazyView(() => import('./components/ShoppingSheet'));
export const whatsNewView = lazyView(() => import('./components/WhatsNew'));
const welcomeView = lazyView(() => import('./components/Welcome'));
const quickView = lazyView(() => import('./components/QuickAdd'));
const settingsPageView = lazyView(() => import('./components/SettingsPage'));
export const priceView = lazyView(() => import('./components/PriceSheet'));

export function App() {
  // A Settings page (M44) is shown in the tab itself, not as a sheet over it.
  const sheet = top.value && top.value.kind !== 'settings';
  const page = settingsShown();
  useEffect(() => onSwipe((d) => view.value === 'diary' && !stack.value.length && step(d)), []);
  return (
    <>
      {/* Stays rendered under the full-screen sheet so its scroll position survives. */}
      <div aria-hidden={sheet}>
        {/* A Settings page has its own header, with the way back. */}
        {!page && (
          <header class="top">
            {view.value === 'settings' || view.value === 'body' ? <h1>{t(view.value)}</h1> : <DateNav />}
          </header>
        )}
        {updateReady.value && (
          <p class="update-bar" role="status">
            <span>{t('updateReady')}</span>
            <button class="btn small" onClick={() => location.reload()}>
              {t('restart')}
            </button>
          </p>
        )}
        <main>
          {view.value === 'diary' && <Diary />}
          {view.value === 'nutrients' && <nutrientsView.Lazy />}
          {view.value === 'body' && <bodyView.Lazy />}
          {/* Settings' pages (M44) show in the tab, with the tab bar, and still step back through history. */}
          {view.value === 'settings' && (page ? <settingsPageView.Lazy page={page} /> : <settingsView.Lazy />)}
        </main>
        {marking.value && <MarkBar />}
        <nav class="tabs" hidden={!!marking.value}>
          {TABS.map((v, i) => (
            <Fragment key={v}>
              {/* Logging food is what the app is for: one tap away on every tab (M75). */}
              {i === 2 && (
                <button class="add" aria-label={t('logFood')} onClick={() => open({ kind: 'search', meal: mealNow() })}>
                  <Icon name="plus" size={26} />
                </button>
              )}
              <button
                class={view.value === v ? 'active' : ''}
                aria-label={t(v)}
                // Start loading Settings on touch, before the click lands.
                onPointerDown={PREFETCH[v]}
                // Leaving a Settings page by its tab: its history steps go with it (M44). Tapping the
                // Settings tab itself on a page does the same: back to the list, as tab bars do.
                onClick={() => goTab(v)}
              >
                <span class="tab-icon">
                  <Icon name={v} />
                </span>
                {v === 'nutrients' ? t('nutrientsTab') : t(v)}
              </button>
            </Fragment>
          ))}
        </nav>
      </div>
      {/* Every sheet in the stack stays mounted (only the top is shown), so going back
          restores it as it was, e.g. the search query and results. */}
      <Toast />
      {stack.value.map((screen, i) => (
        <div key={i} class={opened.value === i ? 'opened' : undefined} hidden={i !== stack.value.length - 1}>
          <ScreenView screen={screen} />
        </div>
      ))}
    </>
  );
}

/** The meal "+" logs to: by the clock today, else the first one without food; the search can change it. */
function mealNow() {
  if (date.value === isoDate(new Date())) return mealAt(new Date());
  return MEALS.find((m) => !entries.value.some((e) => e.meal === m)) ?? 'snack';
}

function ScreenView({ screen: s }: { screen: Screen }) {
  // replaceTop can turn an editor into a detail screen at the same depth: remount by kind.
  switch (s.kind) {
    case 'search':
      return <searchView.Lazy meal={s.meal} replaceEntryId={s.replaceEntryId} pickIngredient={s.pickIngredient} forTemplate={s.forTemplate} />;
    case 'food':
      return (
        <foodView.Lazy foodRef={s.ref} meal={s.meal} entryId={s.entryId} ingredient={s.ingredient} ingredientIndex={s.ingredientIndex} forTemplate={s.forTemplate} stay={s.stay} amount={s.amount} />
      );
    case 'editFood':
      // Supplements have per-unit values: never edit them as per-100 g foods.
      if (s.ref && supplementRefs.value.has(s.ref)) return <supplementView.Lazy foodRef={s.ref} />;
      return <foodEditorView.Lazy foodRef={s.ref} from={s.from} stay={s.stay} name={s.name} meal={s.meal} />;
    case 'copy':
      return <copyView.Lazy meal={s.meal} />;
    case 'scan':
      return <scanView.Lazy meal={s.meal} stay={s.stay} />;
    case 'targets':
      return <targetEditorView.Lazy />;
    case 'recipe':
      return <recipeEditorView.Lazy recipeRef={s.ref} meal={s.meal} from={s.from} />;
    case 'contributors':
      return <contributorsView.Lazy nutrient={s.key} from={s.from} to={s.to} />;
    case 'activity':
      return <activityView.Lazy id={s.id} />;
    case 'supplement':
      return <supplementView.Lazy foodRef={s.ref} />;
    case 'sync':
      return <syncView.Lazy />;
    case 'offUpload':
      return <offUploadView.Lazy code={s.code} meal={s.meal} />;
    case 'template':
      return <templateView.Lazy meal={s.meal} id={s.id} create={s.create} />;
    case 'checkin':
      return <checkinView.Lazy />;
    case 'shopping':
      return <shoppingView.Lazy />;
    case 'price':
      return <priceView.Lazy foodRef={s.ref} />;
    case 'whatsnew':
      return <whatsNewView.Lazy since={s.since} />;
    case 'welcome':
      return <welcomeView.Lazy />;
    case 'quick':
      return <quickView.Lazy meal={s.meal} name={s.name} />;
    case 'settings':
      return null; // shown in the Settings tab (M44), not as a layer
  }
}

/** The day before or after, coming in from its side. */
function step(days: 1 | -1) {
  void loadDay(addDays(date.value, days)).then(() => slideIn(days));
}

function DateNav() {
  const d = date.value;
  const today = isoDate(new Date());
  const pick = useRef<HTMLInputElement>(null);
  // On today the heading opens the phone's own calendar (M86); on another day it goes back to today.
  const onDate = () => {
    const el = pick.current!;
    const now = isoDate(new Date()); // midnight may have passed since this was drawn
    if (d !== now) return void loadDay(now);
    el.value = d;
    try {
      el.showPicker();
    } catch {
      el.click(); // before Chrome 99, Safari 16
    }
  };
  return (
    <div class="datenav">
      <button class="btn icon quiet" aria-label={t('prevDay')} onClick={() => step(-1)}>
        <Icon name="left" />
      </button>
      <span class="date-box">
        <input type="date" ref={pick} tabIndex={-1} aria-hidden="true" onChange={(e) => e.currentTarget.value && void loadDay(e.currentTarget.value)} />
        <button class="date" aria-haspopup={d === today ? 'dialog' : undefined} onClick={onDate}>
          {dayLabel(d)}
          {d === today && <Icon name="down" size={16} />}
        </button>
      </span>
      <button class="btn icon quiet" aria-label={t('nextDay')} onClick={() => step(1)}>
        <Icon name="right" />
      </button>
    </div>
  );
}

/** The Settings page on the stack, the latest one (M44): another sheet may be open on top of it. */
function settingsShown() {
  const s = [...stack.value].reverse().find((x) => x.kind === 'settings');
  return s?.kind === 'settings' ? s.page : undefined;
}

/** The last action's message with "Ångra" (M64), above the tab bar and over sheets. */
function Toast() {
  const m = toast.value;
  // Always in the page (empty when idle), so screen readers announce what is put into it.
  return (
    <div class="toast-slot" aria-live="polite">
      {m && (
        <div class="toast">
          <span>{m.text}</span>
          {m.undo && (
            <button
              class="btn small"
              onClick={() => {
                const undo = m.undo!;
                toast.value = null;
                void undo();
              }}
            >
              {t('undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
