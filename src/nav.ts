// Full-screen sheets as a stack, mirrored in browser history so the Android back
// button (and back gesture) closes the top sheet instead of leaving the app.
import { computed, signal } from '@preact/signals';
import type { Meal } from './lib/db';
import { slideIn } from './motion';
import { view, type View } from './state';

export type Screen =
  /** Search to add a food to a meal, or to swap the food of an existing entry. */
  | { kind: 'search'; meal: Meal; replaceEntryId?: string; pickIngredient?: boolean; forTemplate?: boolean }
  /** Food detail: add a new entry (`meal` when already chosen, else it is asked for; `stay` returns to the search after; `amount` is what the row showed), or edit an existing one (entryId set). */
  | { kind: 'food'; ref: string; meal?: Meal; entryId?: string; ingredient?: boolean; ingredientIndex?: number; forTemplate?: boolean; stay?: boolean; amount?: { grams: number; unit?: string; qty?: number } }
  /** Create (no ref) or edit a custom food. `meal` continues to adding it afterwards; `from` starts with that food's values (M55). */
  | { kind: 'editFood'; stay?: boolean; ref?: string; from?: string; name?: string; meal?: Meal }
  /** Copy the shown day's entries (or one meal's) to another date/meal. */
  | { kind: 'copy'; meal?: Meal }
  /** Scan or type a barcode, then continue to the food screen for `meal`. */
  | { kind: 'scan'; meal: Meal; stay?: boolean }
  /** Adjust macro preset and per-nutrient targets. */
  | { kind: 'targets' }
  /** Create (no ref) or edit a recipe. `meal` continues to logging it afterwards; `from` starts with that meal's foods. */
  | { kind: 'recipe'; ref?: string; meal?: Meal; from?: Meal }
  /** Top foods for one nutrient over a date range. */
  | { kind: 'contributors'; key: string; from: string; to: string }
  /** Log an activity, or change the logged one with `id` (M60). */
  | { kind: 'activity'; id?: string }
  /** Create or edit a supplement. */
  | { kind: 'supplement'; ref?: string }
  /** Sync with another of the user's devices. */
  | { kind: 'sync' }
  /** Add or complete a product on Open Food Facts. */
  | { kind: 'offUpload'; code: string; meal: Meal }
  /** Save a logged meal for later (`meal`), edit a saved one (`id`), or build a new one (`create`). */
  | { kind: 'template'; meal?: Meal; id?: string; create?: boolean }
  /** Last week's check-in (opt-in, M26). */
  | { kind: 'checkin' }
  /** The shopping list (M28). */
  | { kind: 'shopping' }
  /** A food's price (M34): the shopping list's editor, from a cost in the diary. */
  | { kind: 'price'; ref: string }
  /** What's new (M32): releases newer than `since`, else the latest ones. */
  | { kind: 'whatsnew'; since?: string | null }
  | { kind: 'welcome' }
  | { kind: 'quick'; meal: Meal; name?: string }
  /** One page of Settings (M44). */
  | { kind: 'settings'; page: SettingsPageKind };

/** Settings' pages (M44): profile & goal, energy target, features, own foods/recipes/meals, data & about. */
export type SettingsPageKind = 'profile' | 'energy' | 'features' | 'library' | 'data';

export const stack = signal<Screen[]>([]);
export const top = computed(() => stack.value[stack.value.length - 1]);

/** The sheet just opened, by its place in the stack: it slides in. One that is returned to doesn't (M80). */
export const opened = signal(-1);

/** Foods being marked in the diary (M88), by entry id; null when not marking. Its own step: back ends it. */
export const marking = signal<Set<string> | null>(null);

export function mark(id?: string): void {
  if (!marking.value && !settling) history.pushState({ depth: 0, mark: true }, '');
  const next = new Set(marking.value);
  if (id && !next.delete(id)) next.add(id);
  // The last one unmarked: done marking, as in Android's own lists.
  if (id && !next.size) stopMarking();
  else marking.value = next;
}

export function stopMarking(): void {
  if (!marking.value) return;
  marking.value = null;
  if ((history.state as Step | null)?.mark) go(1);
}

interface Step {
  /** Marking foods in the diary. */
  mark?: boolean;
  /** Sheets open at this step. */
  depth?: number;
  /** On another tab than the diary: back goes to the diary first, then out of the app (M80). */
  tab?: boolean;
}
const step = (depth: number): Step => ({ depth, tab: view.value !== 'diary' });

/** Steps being undone (history.go is asynchronous): what is opened meanwhile gets its steps after. */
let settling = false;
function undoSteps(n: number): void {
  if (!n) return;
  settling = true;
  history.go(-n);
}

/** Steps back that haven't landed yet: a second tap meanwhile is the same tap, not one more step. */
let going = false;
function go(n: number): void {
  if (!n || going || settling) return;
  going = true;
  history.go(-n);
}

export function open(s: Screen): void {
  // A Settings page takes the tab's place: it starts at the top, and the list comes back as it was left.
  if (s.kind === 'settings') toTop();
  stack.value = [...stack.value, s];
  opened.value = stack.value.length - 1;
  // Marking ends when something is opened, which takes over its step.
  const next = step(stack.value.length);
  if (!settling) marking.value ? history.replaceState(next, '') : history.pushState(next, '');
  marking.value = null;
}

/** Where each tab, and the page under a Settings page, was scrolled to. */
const scrolled: Record<string, number> = {};
const place = () => `${view.value}${stack.value.filter((s) => s.kind === 'settings').length}`;
const restore = (y = 0) => requestAnimationFrame(() => scrollTo(0, y)); // once the new content is in
function toTop(): void {
  scrolled[place()] = scrollY;
  restore();
}

function show(v: View): void {
  scrolled[place()] = scrollY;
  stack.value = [];
  view.value = v;
  restore(scrolled[place()]);
}

/** The tab bar. The tab already shown: back to its first page, or to its top. */
export function goTab(v: View): void {
  const from = view.value;
  const pages = stack.value.length;
  if (v === from) {
    if (pages) closeAll();
    else scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  show(v);
  if (settling) return;
  if (going) return void (settling = true); // sorted out where it lands
  if (from === 'diary') history.pushState(step(0), '');
  else undoSteps(v === 'diary' ? pages + 1 : pages);
}

/** Swap the top sheet without adding a history step. */
export function replaceTop(s: Screen): void {
  stack.value = [...stack.value.slice(0, -1), s];
}

export function back(): void {
  if (stack.value.length) go(1);
}

/** Close sheets until the nearest one of `kind` is on top (no-op if there is none). */
export function backTo(kind: Screen['kind']): void {
  const s = stack.value;
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i].kind === kind) {
      const n = s.length - 1 - i;
      go(n);
      return;
    }
  }
}

export function closeAll(): void {
  go(stack.value.length);
}

/** What is used of the Navigation API (Chrome 102+), which TypeScript doesn't describe yet. */
interface Navigation {
  entries(): { key: string }[];
  currentEntry: { index: number } | null;
  traverseTo(key: string): { committed: Promise<unknown>; finished: Promise<unknown> };
}

export function initNav(): void {
  history.scrollRestoration = 'manual'; // places are kept here, by tab; the browser's are by step
  window.addEventListener('popstate', (e: PopStateEvent) => {
    const { depth = 0, tab = false } = (e.state as Step | null) ?? {};
    going = false;
    marking.value = null;
    if (settling) {
      // Arrived where goTab was heading; the user may have gone on since: bring the history along.
      settling = false;
      const over = depth + (tab && view.value === 'diary' ? 1 : 0);
      if (over) return undoSteps(over);
      if (!tab && view.value !== 'diary') history.pushState(step(0), '');
      for (let i = 1; i <= stack.value.length; i++) history.pushState(step(i), '');
      return;
    }
    opened.value = -1;
    if (!tab && view.value !== 'diary') return show('diary');
    const was = stack.value.length;
    const page = place();
    stack.value = stack.value.slice(0, depth);
    if (place() !== page) restore(scrolled[place()]);
    if (stack.value.length < was) slideIn(-1);
  });
  // Reloaded on a tab or in a sheet: the app starts on the diary, so the steps to there are undone.
  const { depth = 0, tab = false, mark: marks = false } = (history.state as Step | null) ?? {};
  const steps = depth + (tab ? 1 : 0) + (marks ? 1 : 0);
  // To that very step by its key, never "n steps back": reloaded just as a sheet opens, Chrome's own count
  // is one off (the page can't tell), and counting would leave the app. Without the Navigation API, or if the
  // step isn't there, the steps are kept: a back press there does nothing visible.
  const nav = (window as { navigation?: Navigation }).navigation;
  const first = steps ? nav?.entries()[nav.currentEntry!.index - steps] : undefined;
  if (first) {
    settling = true;
    const done = nav!.traverseTo(first.key);
    for (const p of [done.committed, done.finished]) p.catch(() => {});
    setTimeout(() => (settling = false), 1000); // should those steps be gone: never stuck waiting
  } else history.replaceState({ depth: 0 }, '');
}
