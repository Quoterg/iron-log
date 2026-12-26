// Offline support. Hand-written to stay tiny.
// - The app page: cache-first, updated in the background (M39): a start never waits for the
//   network. A new version is stored only once every script and style it lists (its
//   "iron-log-assets" meta) is cached, so a cached page never lacks its code — offline, or after
//   GitHub Pages replaced the files of the version still running. The app is told, and offers a
//   restart. Only Iron Log's own page is stored (never a Wi-Fi login page). First visit: network.
// - Where the browser can (Chrome 123+), the app page and its entry script and style are read straight from the cache
//   (routes, M79): a start doesn't wait for this worker to boot, which takes a slow phone longer than
//   reading the page. The app then asks for the update check once it is running ("update?").
// - Other pages (privacy, about): cache-first, updated in the background (HTML only).
// - Hashed assets (/assets/*): cache-first, they never change.
// - Food data: content-hashed files (data/*.<hash>.json) are cache-first — never re-downloaded;
//   anything else under data/ is stale-while-revalidate.
const CACHE = 'iron-log-v2';

// The policy and about pages are linked from Settings: available offline from the first run.
const PAGES = ['privacy.html', 'about.html'];
const SCOPE = self.registration.scope;
/**
 * Our files are immutable (hashed) or our own pages: a lookup ignores `Vary`. Without this, a file
 * cached by the worker's own request (no Origin header) didn't match the page's module request
 * (with one) — a miss, and offline a blank start (M39 review).
 */
const ANY = { ignoreVary: true };
/** Stored (as a cache entry, so it survives the worker being stopped) when a newer app page is ready. */
const UPDATE_MARK = `${SCOPE}__update-ready`;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  addRoutes(event);
  // The app page and what it needs to start, right away: offline from the first visit on (that
  // visit's page load happened before this worker was in control). The other screens' files follow
  // at the next start, in the background — a light first visit on a slow phone.
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (c) => {
        await c.addAll(PAGES).catch(() => {});
        const hit = await c.match(SCOPE, ANY);
        const res = await fetch(SCOPE, { cache: 'no-cache' });
        if (isHtml(res)) await storeAppPage(c, res, hit ? await hit.text() : null, true);
      })
      .catch(() => {}),
  );
});

/**
 * Not in the cache: the browser goes to the network, as without a worker. A shortcut's page ("?add")
 * has another address and comes through the fetch handler below. Only what the first picture needs, all
 * cached at install: for some seconds after a file is cached Chrome's route can still miss it (seen in
 * our tests; cause unknown), and offline the browser then remembers a screen's code
 * as failed until the next start. The handler finds those files.
 */
function addRoutes(event) {
  try {
    const { pathname } = new URL(SCOPE);
    const source = { cacheName: CACHE };
    const added = event.addRoutes?.([
      { condition: { urlPattern: { pathname, search: '' }, requestMode: 'navigate' }, source },
      { condition: { urlPattern: { pathname: `${pathname}assets/index-*` } }, source },
    ]);
    added?.catch(() => {});
  } catch {
    // An older browser, or an older form of the API: everything goes through the fetch handler.
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  // The app asks once it listens (a message sent before that would be lost).
  if (event.data?.type !== 'update?') return;
  event.waitUntil(
    caches.open(CACHE).then(async (c) => {
      // (A page that came by a route is the cached page itself: a mark is from before it started.)
      if (!event.data.routed && (await c.match(UPDATE_MARK))) return event.source?.postMessage({ type: 'update-ready' });
      // Look for a newer version, unless the page says it came through the fetch handler, which has
      // looked. A page from before the routes says nothing, and may well have come by a route: without
      // this it would stay on its version for good if this worker's own first look failed (review #117).
      if (event.data.routed === false) return;
      const hit = await c.match(SCOPE, ANY);
      // Nothing cached (the install's downloads failed): this fills the cache.
      await update(c, hit ? await hit.text() : null);
    }).catch(() => {}),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    const appPage = `${url.origin}${url.pathname}` === SCOPE || `${url.origin}${url.pathname}` === `${SCOPE}index.html`;
    event.respondWith(appPage ? appPageCacheFirst(event, req) : pageCacheFirst(event, req));
  } else if (url.pathname.includes('/assets/') || /\/data\/[^/]+\.[0-9a-f]{8}\.json$/.test(url.pathname)) {
    event.respondWith(cacheFirst(req));
  } else {
    event.respondWith(staleWhileRevalidate(event, req));
  }
});

/** The scripts and styles a build of the app page lists; null if it isn't Iron Log's page. */
function assetsOf(html) {
  const m = html.match(/<meta name="iron-log-assets" content="([^"]*)"/);
  return m && html.includes('id="app"') ? m[1].split(' ').filter(Boolean) : null;
}

const isHtml = (res) => res.ok && (res.headers.get('content-type') || '').includes('text/html');

/** What the page itself loads to start: its <script src> and <link href> (style, modulepreload). */
function entryOf(html) {
  return [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(?:\.\/)?(assets\/[^"]+)"/g)].map((m) => m[1]);
}

/** Caches the assets a page lists (or only what it starts with) that aren't cached yet; throws if one can't be fetched. */
async function cacheAssets(cache, html, entryOnly = false) {
  const missing = [];
  for (const a of (entryOnly ? entryOf(html) : assetsOf(html)) ?? []) {
    const href = new URL(a, SCOPE).href;
    if (!(await cache.match(href, ANY))) missing.push(href);
  }
  await Promise.all(missing.map(async (href) => {
    const res = await fetch(href);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await keep(cache, href, res);
  }));
}

/**
 * Stores a file without its `Vary`: the routes above can't be told to ignore it, and a server that
 * varies by Origin would make them miss (this worker's own requests have none, a module's has one).
 */
function keep(cache, req, res) {
  const headers = new Headers(res.headers);
  headers.delete('vary');
  // The body arrives decoded: these described the transfer.
  headers.delete('content-encoding');
  headers.delete('content-length');
  return cache.put(req, new Response(res.body, { status: res.status, headers }));
}

/**
 * Stores a fetched app page as the one to start from — after its whole asset set is cached, so a
 * half-fetched update never becomes the start page. Returns whether it replaced a different page.
 */
async function storeAppPage(cache, res, oldText, atInstall = false) {
  const text = await res.text();
  if (assetsOf(text) == null) return false; // a login page or an error page: never stored
  // A new version: its whole set before switching to it. At install, the page already running:
  // what it needs to start (the rest at the next start, completing the current version's set).
  await cacheAssets(cache, text, atInstall && (oldText == null || text === oldText));
  if (text === oldText) return false;
  await cache.put(SCOPE, new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  if (oldText == null) return false;
  await cache.put(UPDATE_MARK, new Response('1'));
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ type: 'update-ready' });
  return true;
}

async function appPageCacheFirst(event, req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(SCOPE, ANY);
  if (!hit) {
    // First visit: the network; its asset set is cached in the background.
    const res = await fetch(req);
    if (isHtml(res)) event.waitUntil(storeAppPage(cache, res.clone(), null).catch(() => {}));
    return res;
  }
  // This start shows the newest page cached so far; read it before handing it out (a body can be
  // read only once).
  const oldText = await hit.clone().text();
  event.waitUntil(update(cache, oldText).catch(() => {}));
  return hit;
}

/** Fetch the newest page, and tell the app if it differs from the cached one (`oldText`; null: none). */
async function update(cache, oldText) {
  await cache.delete(UPDATE_MARK);
  const res = await fetch(SCOPE, { cache: 'no-cache' });
  if (isHtml(res)) await storeAppPage(cache, res, oldText);
}

async function pageCacheFirst(event, req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ...ANY, ignoreSearch: true });
  const update = fetch(req).then((res) => {
    if (isHtml(res)) cache.put(req, res.clone());
    return res;
  });
  if (hit) {
    event.waitUntil(update.catch(() => {}));
    return hit;
  }
  return update;
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, ANY);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) keep(cache, req, res.clone()).catch(() => {});
  return res;
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, ANY);
  const update = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  if (hit) {
    event.waitUntil(update.catch(() => {}));
    return hit;
  }
  return update;
}
