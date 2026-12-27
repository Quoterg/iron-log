import { render } from 'preact';
import { App, foodView, nutrientsView, searchView, bodyView, contributorsView, copyView, foodEditorView, recipeEditorView, scanView, settingsView, targetEditorView, templateView } from './app';
import { captureInstallPrompt } from './lib/install';
import { warmUp } from './lib/foods';
import { lang, lastLang, loadLang } from './lib/i18n';
import { initNav, open, stack } from './nav';
import { addWater, clock, date, enableUsual, foods, loadDay, loadLibrary, loadServings, loadSettings, loadTemplates, loadUsage, settings, updateReady } from './state';
import { startFoods } from './lib/start-foods';
import { ensurePriceBook } from './lib/cost';
import { getSettings, hasEntries, isoDate } from './lib/db';
import { mealAt } from './lib/usual';
import { applyTheme, watchSystemTheme } from './lib/theme';
import './styles.css';

/** An installed app is resumed far more often than started: look for a new version then too (M61). */
const UPDATE_CHECK_MS = 30 * 60_000;

async function start() {
  initNav();
  applyTheme(); // the boot script already set it; this also sets the bar colour
  watchSystemTheme();
  captureInstallPrompt();
  // Only Swedish is built in; other languages are a small chunk each (cached after first use).
  // Fetch the likely one (last used here, else the browser's) while settings are read, so the
  // pack isn't a second round trip before first paint. If it can't load (offline before it was
  // ever cached), start anyway with the built-in strings.
  const early = loadLang(lastLang() ?? lang.value).catch(() => {});
  foods.value = new Map(startFoods().map((f) => [f.ref, f]));
  performance.mark('il:start');
  await loadSettings();
  performance.mark('il:settings');
  // In parallel (M70): the language pack, and the small local tables then today's diary (custom
  // foods are needed to resolve diary entries, including deleted ones), so the first paint already
  // shows the day instead of an empty diary filling in. loadDay says when the day can be shown: at
  // once if every food it needs is known, else once they are (never 0 kcal that then jumps).
  let shown = () => {};
  const dayShown = new Promise<void>((ok) => (shown = ok));
  const library = Promise.all([loadLibrary(), loadUsage(), loadServings()]).then(() => performance.mark('il:library'));
  const day = library.then(() => loadDay(date.value, shown));
  // Whatever fails below, the app is rendered (review #97: a rejected loadDay must not leave a
  // blank screen); the error is reported, and the diary shows what it has.
  await Promise.all([
    Promise.all([early, loadLang(lang.value).catch(() => {})]).then(() => performance.mark('il:lang')),
    Promise.race([dayShown, day]).catch((err) => console.error(err)),
  ]);
  document.documentElement.lang = lang.value;
  // The snapshot shown so far (M79, lib/snapshot.ts) goes in the same frame as the app comes.
  const root = document.getElementById('app') as HTMLElement & { ilTap?: [label: string, nth: number] };
  // Only a snapshot is cleared (its boot script listens for taps), never an app already drawn; from
  // here on taps reach the app itself, so they are no longer kept.
  if (root.onclick) root.textContent = '';
  root.onclick = null;
  // The user's own next tap goes before one made on the snapshot.
  root.addEventListener('click', () => (root.ilTap = undefined), { capture: true, once: true });
  render(<App />, root);
  performance.mark('il:render'); // M39: measured by e2e/perf.spec.ts
  await day.catch(() => {}); // reported above
  performance.mark('il:day');
  // A tap made on the snapshot is done now, on the same button (the nth with its words).
  if (root.ilTap) {
    const [label, nth] = root.ilTap;
    [...root.querySelectorAll<HTMLElement>('button,input')].filter((b) => (b.getAttribute('aria-label') || b.textContent) === label)[nth]?.click();
  }
  void import('./lib/snapshot').then((m) => m.keepSnapshot()).catch(() => {});
  runShortcut();
  showWhatsNew().catch(() => {}); // offline and not cached yet: next start
  // Back in the foreground: time-of-day suggestions follow the clock, and a new day shows today.
  let shownToday = isoDate(new Date());
  let checked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const today = isoDate(new Date());
    if (today !== shownToday && date.value === shownToday) void loadDay(today);
    else clock.value = Date.now();
    shownToday = today;
    if (updateReady.value || Date.now() - checked < UPDATE_CHECK_MS) return;
    checked = Date.now();
    // (Says nothing of how the page started: the worker tells of a version it has found since, or looks for one.)
    navigator.serviceWorker?.controller?.postMessage({ type: 'update?' });
    void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {}); // the worker itself
  });
  void loadTemplates(); // only the add sheet and Settings use them
  // Load the food database in the background once the diary is on screen.
  requestIdleCallbackShim(() => {
    // Food databases first (loaded and indexed in the worker); the split-out screens are small and
    // go a moment later, so the service worker has them for offline use.
    warmUp(lang.value);
    // The later screens' Swedish strings first (M39b): every sheet needs them, so they're cached
    // (offline) and in memory before the first one opens.
    void import('./lib/strings-later').catch(() => {});
    void searchView.prefetch(); // opened by every "Lägg till"
    setTimeout(() => {
      // One at a time when idle (M39): not a burst of fetches next to the first taps on a slow phone.
      prefetchInTurn([
        foodView, nutrientsView, settingsView, targetEditorView, recipeEditorView, bodyView,
        contributorsView, templateView, scanView, foodEditorView, copyView,
      ]);
      if (settings.value.costs) ensurePriceBook(); // food cost (M34): prices for the diary
      if (settings.value.adaptive && settings.value.adaptiveFollow) void import('./lib/follow').then((m) => m.runFollow()).catch(() => {});
      enableUsual(); // after the food data started loading: it competes with nothing on screen
    }, 1500);
  });
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    // Pages start from the cache (M39); a newer version fetched meanwhile is offered as a restart.
    navigator.serviceWorker.addEventListener('message', (e) => {
      if ((e.data as { type?: string } | null)?.type === 'update-ready') updateReady.value = true;
    });
    // Asked for once listening: the worker may have found it before this code ran, or not have been
    // started at all (its routes, M79) and looks for one now.
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    navigator.serviceWorker.controller?.postMessage({ type: 'update?', routed: nav?.workerStart === 0 });
  }
  // Ask the browser not to evict our local data (matters on iOS/low-storage devices).
  void navigator.storage?.persist?.();
}

/** Once after a release (a new version in package.json): what's new since the version last seen. */
async function showWhatsNew() {
  if (stack.value.length) return; // a shortcut opened a sheet: next start instead
  const { markSeen, whatsNewSince } = await import('./lib/version'); // not needed for first paint
  const since = await whatsNewSince(async () => !!(await getSettings()) || (await hasEntries()));
  // The user may have opened a sheet meanwhile (slow storage): then it's shown next start.
  if (since && !stack.value.length) {
    open({ kind: 'whatsnew', since });
    markSeen();
  }
}

/** Home-screen shortcuts (manifest.webmanifest): `?add` opens the add sheet, `?water` adds 2 dl. */
function runShortcut() {
  const q = new URLSearchParams(location.search);
  if (!q.has('add') && !q.has('water')) return;
  // Drop the query first, so a reload doesn't run it again.
  history.replaceState(history.state, '', location.pathname + location.hash);
  // Water goes to today (the diary opens on today; be explicit anyway).
  if (q.has('water')) void loadDay(isoDate(new Date())).then(() => addWater(200));
  else open({ kind: 'search', meal: mealAt(new Date()) });
}

function prefetchInTurn(views: { prefetch: () => Promise<void> }[]) {
  const next = () => {
    const v = views.shift();
    if (v) requestIdleCallbackShim(() => void v.prefetch().finally(next), 300); // a short gap, not a long wait
  };
  next();
}

function requestIdleCallbackShim(fn: () => void, timeout = 2000) {
  if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout });
  else setTimeout(fn, 300);
}

void start();
