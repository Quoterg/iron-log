// The instant start (M79): the diary as last seen is kept as HTML and shown by a small inline script
// (SNAP_BOOT in csp.ts) before any of the app's code has loaded, the way a native app draws its first
// screen at once. The app then replaces it in one frame (main.tsx). Loaded after the first render.
import { effect } from '@preact/signals';
import { isoDate } from './db';
import { lang } from './i18n';
import type { Food } from './nutrients';
import { build, FOODS_KEY } from './start-foods';
import { marking } from '../nav';
import { date, entries, foods, prevEntries, toast, updateReady, usage, view } from '../state';

export const SNAP_KEY = 'iron-log-snap';

export interface Snap {
  /** The build it belongs to (the entry script): another build may have other styles. */
  v: string;
  /** The day shown: on another day only the frame around the diary is used. */
  d: string;
  l: string;
  h: string;
}

/** How many of the most used foods are kept besides the day's: the lists in the search start with them. */
const USED = 60;
let off = false;
/** What was last written, so an unchanged list isn't written again. */
let foodsKept = '';

/** The databases' foods the next start needs (the user's own are in IndexedDB already). */
function saveFoods(): void {
  const used = [...usage.value.values()].sort((a, b) => b.count - a.count).slice(0, USED);
  const refs = new Set([...entries.value, ...prevEntries.value, ...used].map((x) => x.foodRef).filter((r) => /^(slv|usda):/.test(r)));
  const list = [...refs].map((r) => foods.value.get(r)).filter((f): f is Food => !!f);
  const key = list.map((f) => f.ref).join();
  if (!list.length || key === foodsKept) return;
  localStorage.setItem(FOODS_KEY, JSON.stringify({ v: build(), foods: list }));
  foodsKept = key;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** The page's HTML without what must not come back: the CSP allows no style attributes, so those are set by the script. */
export const toSnap = (html: string): string => html.replace(/ style="/g, ' data-s="');

function save(): void {
  clearTimeout(timer);
  timer = undefined;
  // Only today's diary: that is what the app opens on. It stays rendered under a sheet.
  const page = document.querySelector('#app > div');
  // Nor while foods are marked (M88): the next start isn't marking. Saved when that ends.
  if (off || marking.value || !page || view.value !== 'diary' || date.value !== isoDate(new Date()) || !page.querySelector('.meal')) return;
  const copy = page.cloneNode(true) as Element;
  copy.removeAttribute('aria-hidden');
  for (const e of copy.querySelectorAll('.update-bar, .toast')) e.remove(); // only true just now
  // Only the first screen of it: the rest would cost layout time on the phones this is for.
  const [from, to] = [page.querySelector('main')!.children, copy.querySelector('main')!];
  const top = page.getBoundingClientRect().top;
  for (let i = from.length - 1; i >= 0 && from[i].getBoundingClientRect().top - top > innerHeight; i--) to.children[i]?.remove();
  const snap: Snap = { v: build(), d: date.value, l: lang.value, h: toSnap(copy.outerHTML) };
  try {
    localStorage.setItem(SNAP_KEY, JSON.stringify(snap));
    saveFoods();
  } catch {
    // Full or blocked: the next start is an ordinary one.
  }
}

/** Keep the snapshot current: a second after the diary last changed, and when the app is left. */
export function keepSnapshot(): void {
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 1000);
  };
  const main = document.querySelector('#app main');
  if (main) new MutationObserver(later).observe(main, { childList: true, subtree: true, characterData: true, attributes: true });
  effect(() => {
    void [view.value, date.value, toast.value, updateReady.value, marking.value];
    later();
  });
  const leave = () => document.visibilityState === 'hidden' && save();
  document.addEventListener('visibilitychange', leave);
  window.addEventListener('pagehide', save);
  save();
}

/** The data was deleted or replaced: nothing old may be shown at the next start. */
export function forgetSnapshot(): void {
  off = true;
  clearTimeout(timer);
  try {
    localStorage.removeItem(SNAP_KEY);
    localStorage.removeItem(FOODS_KEY);
  } catch {
    // Blocked: there is none.
  }
}
