# Roadmap

Goal: a Cronometer-class, open-source nutrition tracker that is Swedish-first, works
everywhere, and stays fast on old low/mid-range phones (see [ARCHITECTURE.md](ARCHITECTURE.md)).

One milestone ≈ one weekly session (~5M tokens). If a milestone turns out larger, split it
(`M7a`, `M7b`) here and do the first part. Mark done with `[x]` and the PR number.
Status of the current work lives in [PROGRESS.md](../PROGRESS.md).

## Phase 1 — Usable daily tracker (Sweden)

- [x] **M1 Foundation** — Preact PWA, Livsmedelsverket data pipeline, worker search
  (diacritics + Swedish compounds), diary with meals, NNR 2023 targets, nutrients view,
  settings (sv/en, sex, kcal), offline service worker, size budget, unit + Playwright tests.
- [x] **M2 CI & deploy** — GitHub Actions: unit tests, build + size budget, Playwright smoke
  (Moto G4 + 4× CPU throttle) on PRs; deploy `main` to GitHub Pages; README badge + live link.
  Lighthouse CI gate (mobile, simulated slow 4G): performance ≥ 90, FCP ≤ 1.8 s, LCP ≤ 2.5 s,
  TBT ≤ 200 ms, CLS ≤ 0.1. (TTI no longer exists in Lighthouse; LCP + TBT replace it.)
- [x] **M3 Food detail & custom foods** — Food detail screen (all nutrients per 100 g and per
  chosen amount, source + license). Create/edit/delete custom foods (stored in IndexedDB,
  searchable alongside built-in foods, `custom:<uuid>` refs). Edit an entry's food/meal/date.
- [x] **M4 Fast re-logging** — Recent & frequent foods shown before typing; favourites; copy a
  meal or a whole day to another date; search ranking boosted by the user's own history.
  Rank everyday items first ("ris" → cooked rice before raw).
- [x] **M5 Your data** — Export/import everything (JSON backup + CSV of diary/nutrients),
  "storage is persistent" status, delete-all. Prompt to install to home screen (iOS hint).
- [x] **M6 Serving sizes** — Household units per food (st, dl, msk, tsk, portion, skiva) from a
  curated table for common SLV foods + user-defined servings; amount picker supports units.
- [x] **M7 Barcode scanning** — Open Food Facts lookup by barcode (typed or scanned), mapped to
  the nutrient vector, cached locally. Camera scanning via `BarcodeDetector` where available,
  lazily loaded WASM fallback (zxing-wasm) only when the scanner opens. Attribution (ODbL).

## Phase 2 — Cronometer depth

- [x] **M8 Profile-based targets** — Age, weight, height, body fat %, activity → energy need
  as on tdeecalculator.net (Katch–McArdle with body fat %, else Mifflin–St Jeor; activity
  1.2–1.9 — owner's choice, M8.1); NNR 2023 age bands (18–24, 25–50, 51–70, 71+),
  pregnancy/lactation, post-menopause iron. Unit tests against NNR tables.
- [x] **M9 Target editor** — Per-nutrient min/max overrides, macro targets in g or E%,
  presets (NNR default, high-protein, low-carb, keto), reset to defaults.
- [x] **M10 Recipes** — Recipes from ingredients, servings, cooked yield/weight change;
  log by serving or grams; recipe nutrient summary.
- [x] **M11 Global food data** — USDA FoodData Central (Foundation + SR Legacy, public domain)
  mapped to the same nutrient keys; data split per source and loaded by language/region
  setting; keep each file within budget; source badges in results.
- [x] **M12 Body log & charts** — Weight, body fat, waist; tiny hand-written SVG charts
  (no chart library); trend line (moving average).
- [x] **M13 Reports & insights** — Day/week/month averages per nutrient, "top contributors"
  for any nutrient, nutrient-gap highlights vs. targets, simple streaks.
- [x] **M14 Activity** — Exercise log (MET table, kcal burned), optional adding of burned
  energy to the day's target; water intake.
- [x] **M15 Supplements** — Supplements with per-unit nutrients, daily dose checklist, quick log.
- [x] **M15b Supplement schedules** — Weekdays and time of day for daily supplements. Reminders
  aren't possible for a web app without a server (browsers can't schedule notifications for a
  closed app), so the checklist itself is the reminder.
- [x] **M16 More nutrients** — Vitamin K, B5, biotin, copper, manganese (USDA) and DPA (SLV/USDA)
  with NNR 2023 targets; nutrient detail pages (target, your top sources, richest foods).
- [x] **M16b Amino acids** — The 9 essential amino acids (Met+Cys and Phe+Tyr combined) from USDA,
  targets per kg body weight (WHO/FAO/UNU 2007); low ones show up in the Nutrients tab's "worth a
  look" like any other nutrient.

## Phase 3 — Everywhere

- **M17 Sync** — **Decided (owner, 2026-10-09): device-to-device sync**: QR code + direct
  encrypted WebRTC connection between two of the user's devices, no server, no account. Own-cloud
  file sync or a server only later if needed. The app stays fully usable without it.
  - [x] **M17a Sync engine** — change tracking (`meta` store with tombstones, DB v9) on every
    write, transport-agnostic merge (newest change wins), validation of incoming records.
  - [x] **M17b Pairing** — "Synka" screen: QR offer/answer exchange (camera or pasted code),
    WebRTC data channel on the same network (no STUN server), messages split into parts (a first
    sync is several MB; data channels cap message size), progress, reload of state after sync.
- [x] **M18a Accessibility audit** — axe-core (WCAG 2.1 A/AA) in light and dark mode, and 200 %
  text size at 360 px without horizontal scrolling, on: diary (empty/first run), food search, food
  amount, edit entry, custom food editor, barcode scan, copy day, nutrients, nutrient detail,
  targets editor, body log with chart, settings (profile, sources, your data), activity sheet,
  supplement editor, recipe editor, privacy and about pages. Lighthouse accessibility ≥ 0.95 gates CI.
- [x] **M18b Languages** — Language packs loaded on demand (only Swedish in the first bundle);
  Danish, German, Finnish and Somali (machine-assisted, owner-reviewed) incl. nutrient, activity and unit
  names; locale-aware numbers and dates.
- [x] **M18c Language review** — Owner reviewed and approved da/de/fi/so (2026-10-09); "beta"
  labels removed.
- [ ] **M18d Screen-reader pass** — Manual TalkBack/VoiceOver walk-through of the main flows.
- [x] **M19 App stores (prep)** — Privacy policy, landing page, store listing texts, F-Droid
  notes, Bubblewrap config and build guide.
- [x] **M19b App stores (publish)**
  - Done: domain/package id decided (free user site quoterg.github.io serves the root; package
    `io.github.quoterg.ironlog`); data-safety answers decided (conservative, docs/STORE-LISTING.md).
  - Done (2026-10-09): first signed build by the owner (upload key kept by the owner);
    `https://quoterg.github.io/.well-known/assetlinks.json` live with its fingerprint, verified
    with Google's Digital Asset Links API; minSdk 24 (Android 7.0).
- [ ] **M19c Store listings (optional, owner's choice)** — Google Play (one-time fee) with Play App
  Signing, then add Play's app-signing fingerprint to assetlinks.json; and/or F-Droid (commit the
  generated Android project).
- [x] **M20 Contribute back (links only)** — Submit missing products/photos to Open Food Facts from the app;
  report data errors; contributor docs. (Done as links to OFF's own add/edit pages — no OFF
  credentials pass through the app — plus prefilled GitHub issues and CONTRIBUTING.md.)
- [x] **M20b In-app Open Food Facts upload** — From the scan flow: name, brand, the label's
  nutrition per 100 g and photos (front, nutrition table) go to Open Food Facts with the user's
  own OFF login (memory only, never stored); the product is then logged right away.
- [x] **M21a Content-Security-Policy** — S2 in docs/SECURITY-REVIEW.md: CSP meta tag in the app
  (production builds) and the static pages; an e2e walk through the main flows fails on any violation.
- [x] **M21b Security housekeeping (low)** — S4 bounds on sync input (smaller MAX_PARTS, summary
  size/values checked, batch count capped; tests), S5 supply chain (`--frozen-lockfile` in CLAUDE.md
  and docs/ROUTINE.md, dependabot for npm + actions, SECURITY.md).
- [ ] **M22 Own origin — deferred (owner decision, 2026-10-09)** — S1 in docs/SECURITY-REVIEW.md.
  The owner keeps `quoterg.github.io` for now with safeguards (2FA on; never rename/delete the
  account; no GitHub Pages on any other repo; user-site repo stays minimal — see CLAUDE.md). Revisit
  before promoting the app widely: then move to its own origin (free GitHub organization or own
  domain) with a "move my data" path and a new Android build. Don't start it without the owner.

## Phase 4 — Faster than the rest, and a coach when you want one

Owner decisions (2026-10-11): all of "logging in 3 seconds" (plan 1A); from the coaching plan the
adaptive energy expenditure, a shopping list, and a weekly check-in with recommendations. Anything
that adapts or advises (adaptive expenditure, swaps, recommendations, check-in) is **opt-in and
off by default** — the app
must never feel preachy. Everything stays on the device, lazy-loaded, within the size budget.

- [x] **M23 Meal templates & portion memory** — Save a logged meal as a named "saved meal" (rename,
  drop foods or remove it later, also from Settings) and log it in one tap; saved meals show in the
  add sheet before typing. Each food
  opens at the amount and unit you usually log; quick multipliers (½×, 1×, 1½×, 2×) in the amount
  picker. One-tap "same as yesterday" per meal (builds on the M4 copy sheet). Templates are part
  of backup and sync.
- [x] **M24 "Your usual" & shortcuts** — Suggest a whole meal only when it truly is the usual, never
  as noise. Rules (unit-tested, tune only with data): the same meal (≥ 80 % of its energy from the
  same foods) was logged in that meal slot on ≥ 4 of the last 6 comparable days (weekdays vs.
  weekends separately), it is the slot's time of day, and the meal is still empty today. One card
  at most, at the top of that meal; one tap logs it, the amount is editable afterwards. Dismissing
  hides it for the day; three dismissals in a row pause it for that slot for 14 days; an off switch
  in Settings. "Time of day" = around when the user logs that meal (1 h before to 1½ h after), else
  a default window. Plus home-screen shortcuts "Lägg till mat" (add sheet for the meal of the time
  of day) and "Vatten +2 dl" (web manifest `shortcuts`, and android/twa-manifest.json — the Android
  app gets them with the next Bubblewrap build). Water already has quick buttons in the diary.
- [x] **M25 Adaptive energy expenditure (opt-in)** — Off by default (Settings); many users prefer
  a constant calorie target, and with it off nothing changes and nothing is shown. When on, estimate real daily expenditure from the weight trend
  (M12 moving average) and logged intake over the last 2–4 weeks (≈ 7700 kcal per kg, smoothed;
  only days marked complete count — add a one-tap "day complete" mark to the diary, with days
  far below the user's typical intake treated as incomplete when unmarked; needs ≥ 10 such days and ≥ 3 weigh-ins, otherwise it says so).
  Shown with its uncertainty next to the formula-based value (M8). The user can choose to use it
  as their energy target, with a goal (lose / maintain / gain) and a pace capped at safe limits
  (never below a minimum intake, at most ~0.75 % body weight per week). Never changes targets by itself.
- [x] **M26 Weekly check-in (opt-in)** — Off by default; turned on in Settings. Once a week: averages,
  weight trend, adaptive expenditure and a suggested energy target (only if M25 is on) for the chosen goal (accept or
  ignore), what went well, and at most one recommendation to reach the goals (from M27's scoring).
  Neutral wording, no streak pressure or guilt, no notifications unless the user asks.
- [x] **M27 Gap fixer & swaps (opt-in)** — Off by default ("Suggestions" in Settings). For nutrients
  short over the period (only where the M13 coverage rule allows), suggest foods the user already
  eats, then Swedish staples, ranked by how much of the gap they cover per kcal; and swaps for
  frequently logged foods ("rye bread instead of white bread: +fibre, +iron"). Stays within NNR,
  no medical claims. A "what if" preview on the food detail (how today's bars would move) has its
  own switch, on by default since it is information, not advice.
- [x] **M28 Shopping list** — Build a list from templates, recipes and planned days (pick meals for
  the coming days); quantities summed per food and rounded to shop-friendly units, grouped by
  store section; tick off items, share as plain text. Stored locally, part of backup and sync.

## Phase 5 — Look and feel

- [x] **M29 Hologram theme: "Natt" and "Dag"** — Owner's choice (2026-10-11). The approved mockups
  of every main screen in both themes (Dagbok, Näringsämnen, Kropp, Inställningar, Lägg till mat)
  are on the design canvas (https://claude.ai/artifact/FWjxwKoTNUpi9BN3bLFV25, rows "M29 theme").
  Natt = Hologram: near-black #050912, teal/violet glows, translucent glass cards with thin teal
  borders, large light-weight numbers, floating pill tab bar, violet "Som vanligt". Dag = Daylight:
  pearl #eef1f8, white frosted cards, the same glows softer, near-black primary buttons.
  - Both as colour tokens in styles.css (they replace today's light/dark sets) plus the new
    shapes: card radius/borders, pill nav, segmented controls, big-number type. Every screen and
    sheet, not just the diary; charts (LineChart, bars) take the theme colours.
  - Setting "Utseende": Auto (follows the phone) / Dag / Natt, device-local like the language,
    applied before first paint (no flash), also in the web manifest's theme colours.
  - Fast on old phones: no backdrop-filter or filter: blur — the glows are radial gradients drawn
    once on a fixed background layer, glass is plain rgba. System fonts (no web font download).
  - Contrast ≥ 4.5:1 on glass in both themes (axe e2e in Dag and Natt, 200 % text); CSS stays
    within 8 KB gzip, initial JS unchanged within ±0.3 KB; Lighthouse unchanged.
- [x] **M30 Shopping list: prices and biggest items** — Owner's choice (2026-10-13). The list restocks
  from what was eaten in the last 7 days (planned days ahead only when there are any). Per line a
  "Pris" editor takes the shelf's comparison price (kr/kg, kr/l via the food's density, kr/st via its
  piece weight), remembered per food as kr/kg (new synced store `prices`); own items take a price in
  kr. Estimated total ("~420 kr · 3 utan pris") and a "Största posterna" view: lines by cost with
  their share of the total.
- [x] **M31 Offer links** — For the biggest items, one tap opens a chosen store's own search for the
  item (Willys, Hemköp, Coop, Lidl, City Gross search pages; ICA's offers page — its search needs a
  store). The user picks their chains (synced setting). The app fetches nothing: links open the
  store's site with the item's name (privacy page says so).
- [x] **M32 What's new** — The app gets a version (package.json) and a changelog (`src/changelog.ts`,
  every language). After a release, the first start shows "Nyheter i <version>" once; a fresh
  install shows nothing; minor web deploys without a version bump show nothing. Releasing = bump the
  version and add its entry (rule in CLAUDE.md).
- [x] **M33 Typical prices, updated twice a year** — Owner's choice (2026-10-13). A bundled table of
  typical Swedish prices (kr/kg) for Livsmedelsverket's foods, used where the user typed no price.
  - **Coverage check first** (as planned): Open Prices has ~5 200 SEK prices but no meat, fish or
    eggs, and is skewed to a few contributors' baskets. Owner's choice: a **hand-made base list** of
    ~200 shelf prices instead (`scripts/prices-spec.mjs` + `data/prices-base.json`: willys.se
    comparison prices, median of the matching products, compiled by hand once a year with
    `pnpm data:base-prices`). Open Prices replaces a shelf price only with ≥ 3 prices from ≥ 2 stores
    in 12 months **and** within ×1.5 of it (22 items today).
  - **Spread to the foods** with Livsmedelsverket's own data (raw commodities per food, with raw
    weights): a food named by an item gets its price; cooked foods of raw-priced items by the raw
    weight in them (cooked pasta = 50 g dry per 100 g); other raw foods and home-style dishes summed
    from their raw commodities when ≥ 90 % of the raw weight has a price; industrial products only
    by a shelf price. Result: **2 364 of 2 606 foods** (all 59 popular ones), 8.9 KB gzip.
  - **Kept current** by SCB's consumer price index per food group (CC0, monthly, 85 groups): a
    scheduled workflow (`.github/workflows/prices.yml`, 1 March and 1 September) refetches, rebuilds,
    runs the unit tests (including sanity checks of the table) and opens a PR "Prices: …", starting
    CI on it; it fails if coverage drops > 10 % and reminds when the shelf prices are ~a year old.
  - **App**: setting "Visa uppskattade priser (typpriser)" in Settings → Matkostnad (off by default,
    synced, in backups). On: the shopping list prices lines without an own price as "≈ 18 kr", the
    total says how much is typical prices, and the price editor shows "≈ typpris … kr/kg". The table
    is lazy (fetched when on, prefetched when idle for offline). Sources credited in Settings and on
    the about/privacy pages; nothing is fetched from shops.
- [x] **M34 Cost per food and meal in the diary** — Owner's choice (2026-10-13), after M33. Setting
  "Visa matkostnad" (Settings, **off by default**, synced like the other opt-ins) turns on M33's
  typical prices and shows costs in the diary:
  - each entry: "~4 kr" next to its energy (own price > typical price; recipes add up their
    ingredients; foods with no price show nothing);
  - each meal: total in its header ("Frukost · ~23 kr"; "minst ~23 kr" when some entries lack a
    price), and the day's total under the day summary;
  - tapping a cost opens the food's price editor (the same one as the shopping list), so a wrong
    estimate is fixed in one place.
  - Performance: when the setting is off nothing extra loads; when on, the price table loads after
    first paint and costs appear when ready. Initial JS within +0.4 KB; Lighthouse unchanged.
  - Tests: unit (cost per entry, recipes, units, missing prices, the typical/own precedence), e2e
    (off by default; on → entry and meal costs; editing a price updates them; off again hides
    them), axe and 200 % text with costs shown.

- [x] **M35 Goal in the profile; follow the estimate** — Owner's choice (2026-10-13). The goal
  (Gå ner / Behålla / Gå upp) and pace (0.25–0.75 kg/week, ≤ 0.75 % of body weight per week) move
  from the adaptive card into the profile, next to the energy target, always visible:
  - the automatic (formula) target follows the goal: need ± pace × 7700 / 7 (0.5 kg/week = 550
    kcal/day), never below 1200/1500 kcal or the basal rate; no goal while pregnant/breastfeeding;
  - the adaptive card shows the measured expenditure and the target for that goal ("Använd");
  - **"Följ uppskattningen automatiskt"** (opt-in): once per ISO week (synced, so once per user) the
    target moves toward the adaptive suggestion by **at most ±150 kcal**, never below the floor; the
    diary shows "Energimålet följer din förbrukning: nu 2 430 kcal/dag (+150)" that week. Nothing
    happens until the estimate has enough data (10 days, 3 weigh-ins over 14 days).
- [x] **M36 Find scanned products again** — Owner's choice (2026-10-15; options 1 and 2 of 5). Scanned
  products were findable only by their Open Food Facts name and dropped out of "Senaste" (15):
  - **"Skannade varor (n)"** in the food search, before typing: every scanned product, most recently
    used first (collapsed until tapped);
  - **search by what is on the package**: generic name, the most specific categories, all brands and
    the barcode (any part of it, e.g. its last digits) are indexed as search words (`Food.terms`);
    products scanned before M36 are found by their barcode (their other words come with a new scan).
  - Later options, not done: own names for products, "Mina livsmedel" (all logged foods), scan to
    find offline first.
- [ ] **M37 Veckomenyn** — Owner's choice (2026-10-15). **Wait for the owner's go before starting.**
  "Make me a week from foods I actually eat that hits my targets and budget": a meal plan for 1–7
  days built from the user's own history, saved meals and recipes, then sent to the shopping list.
  - **Input** (a small sheet, from the diary and the shopping list): days (1–7), which meals, energy
    target (the profile's, goal included), budget per week in kr (optional, uses M33/M34 prices),
    nutrients to prioritise (default: those the user is often low in, from the reports), foods to
    avoid; "use only foods I have logged" on by default.
  - **Building it** (in the worker, lazy): candidate foods = the user's logged foods + saved meals +
    recipes from the last ~90 days, with their usual portion and meal; a small linear/integer
    optimisation (own simplex/branch-and-bound, no library, a few KB) picks portions per meal that
    meet energy (±5 %) and protein, reach NNR recommended intakes for the chosen nutrients, stay
    under the budget and within the upper limits, and varies the days (a food at most N times a
    week, meals look like the user's real meals — breakfast foods for breakfast). Falls back to the
    closest plan when no plan meets everything, and says which targets it couldn't reach and why.
  - **Result**: day by day, meal by meal, with kcal, cost per day/week and the nutrients reached
    (bars as in the reports); swap any item ("byt", next-best food for that slot) or lock it and
    re-plan; "Lägg i dagboken" puts a day as planned entries; "Till inköpslistan" adds the week.
  - Nothing leaves the device; no new network requests. Fast on old phones: the candidate list is
    hundreds of foods, not the whole database; target < 1 s for 7 days on a Moto G4 profile (CPU ×4).
  - Tests: unit (solver on small known problems; constraints met; infeasible case explained; budget;
    variety), e2e (plan a 3-day menu from a seeded history → targets shown, swap, to the shopping list,
    to the diary), axe and 200 % text; size: initial JS unchanged (all lazy).
- [x] **M38 Food cost in the summaries** — Owner's choice (2026-10-15).
  For users with Matkostnad on (M33/M34), cost joins the existing summaries — no new screen:
  - **Näringsämnen tab, 7 and 30 days:** "Matkostnad i snitt: ~62 kr/dag · ~434 kr/vecka" (30 days
    also "· ~1 860 kr/månad") — averages per logged day (as the nutrient averages), and that average
    for a week/month, not sums of the period; "(minst …)" when some foods have no price.
  - **Weekly check-in:** "Maten kostade ~430 kr förra veckan (~62 kr/dag), +5 % mot veckan innan."
  - Same prices as the diary (own > typical, recipes by ingredients); computed in the lazy cost
    chunk, nothing in the first bundle; hidden when Matkostnad is off.
  - Tests: unit (week/30-day sums and averages, partial, unlogged days), e2e (off → nothing; on →
    7/30-day lines, check-in line with the change against the week before).

## Phase 6 — Faster (M39)

Owner's choice (2026-10-15): five ways to make the app faster without losing anything, measured on the
emulated Moto G4 (CPU ×4) by `e2e/perf.spec.ts` (test-results/perf.json).

- [x] **M39a Snabbare: measure, start from the phone, smaller first bundle** —
  - Timing marks (`il:render`, `il:day`) and `e2e/perf.spec.ts`: cold start, warm start, warm start
    with the app page 2 s late (a poor connection), first search. Routes see the service worker's
    fetches (`PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS`, playwright.config.ts).
  - **Pages cache-first** (sw.js): a start never waits for the network; a new version is fetched in
    the background, used at the next start, and offered as "Ny version – Starta om" (asked for by the
    app once it listens, so the message isn't lost). Offline start unchanged. Measured: warm start
    with a slow connection **~2 110 ms → ~115 ms** to the diary.
  - **Smaller first bundle:** the food detail and Näringsämnen screens load right after start (with
    the other split-out screens) instead of in it: initial JS **38.3 → 34.8 KB**.
- [x] **M39b Snabbare, part 2** — measured first (perf.spec.ts now also: a logged day, a search right
  after start, the start's steps), then only what measurably helps:
  - **Done (a):** the 229 Swedish strings only later screens use moved from i18n.ts to
    `strings-later.ts`, loaded with every lazy screen (lazy.tsx) and by the one other module that
    needs them; `strings-split.test.ts` guards the split from the import graph. **Initial JS 34.9 →
    30.4 KB.** Lighthouse (median of 3): FCP 1 253 → 1 189 ms, TTI 1 646 → 1 570 ms, TBT 58 → 37 ms,
    script start-up 174 → 125 ms.
  - **Not done, by measurement:** (b) diary before the library — reading it takes ~5–40 ms;
    (c) build-time food data/index — a search right after start already answers in ~190 ms (80 ms
    of it the typing pause) and a columnar layout is only 11–15 % smaller while every existing user
    would download the data again; (d) diary/report rendering — no stutter measured. Revisit if the
    numbers change.

## Phase 7 — Fruit in season (M40)

- [x] **M40 Frukt i säsong** — Owner's choice (2026-10-21: ideas 2 + 3, automated, not hand-made;
  with the amount for a week). Opt-in (Settings → Förslag), a card in Näringsämnen (7/30 days):
  - **Seasons from official statistics**, no hand-made calendar (`pnpm data:fetch-fruit` /
    `data:build-fruit`, run with the prices on 1 March and 1 September): SCB's monthly imports by
    product code and sending country (ImpTotalKNMan), averaged per month over 3 years; Swedish fruit
    from Jordbruksverket (yearly harvests JO0102R21/R11, spread over the months Swedish growers sold
    it by the monthly producer prices JO1001L2: strawberries Jun–Aug, apples Aug–Jun). Fruit sent on
    by a European trade hub (mango via the Netherlands) counts as from outside Europe: share
    min(1, the country's imports from outside the EU ÷ its exports) that month (Eurostat Comext).
    In season = ≥ 40 % of the fruit's best month, ≥ 100 t, and the allowed origins ≥ 20 % (Swedish)
    / 30 % (Europe) of what's in the shops. Table `src/lib/fruit-season.json` (~2 KB gzip, lazy).
  - **From where (idea 3):** Svenskt / Sverige + Europa (default) / Hela världen; each fruit shows
    "svensk", "mest från Spanien" or "längre ifrån".
  - **Week's amount:** goals = gaps in vitamins, minerals and fibre that some fruit in season helps
    with, most important first (shortfall × 1.3 for NNR's Nordic concern nutrients); chosen by default:
    the most important that a week of fruit closes at least halfway (≤ 3; any can be picked). Whole
    portions (st/dl), per kcal, ≤ 1 portion of a fruit a day, ≤ 4 kinds, ≤ 1 750 g a week; says how
    much of each goal it covers, when fruit alone isn't enough, and the week's cost (Matkostnad on).
  - Not done: wild Swedish berries (no statistics), Swedish pears/plums by month (no monthly data —
    pears borrow the apple months), fruit names in da/de/fi/so (English, like food names).
- [x] **M40b What fruit helps with** — Owner's report (2026-10-21): goals only for what fruit is a
  source of by the EU claim rule (≥ 15 % NRV per 100 g, fibre ≥ 3 g) over all fruits' data, shown on
  the card; a goal with no source in season from here says where (wider origin) or when (months).
  The week is a broad shopping list: every such nutrient below target, all on by default, one list
  covering them together (energy weighs gently). Layout: last on the page, list first, coverage in
  the goal chips, the rest under "Mer", origin in Settings.
- [x] **M40d Partly missing data** — Owner's report: food without vitamin data (scanned products) hid
  every gap ("Du får tillräckligt"). The card now counts nutrients any logged food reports and notes
  the ones whose totals are partly missing data.

## Phase 8 — Quality of life

- [x] **M41 Energy target, recipes, meals** — Owner's report (2026-10-27):
  - **One owner of the energy target:** the profile's formula ("Räkna ut energibehovet automatiskt")
    and the weekly follow fought — the follow unticked the box, ticking it again overwrote the follow,
    and a goal change did nothing until the next ±150 kcal step. Now the follow, when on, alone sets
    the target (box locked, note); turning it on takes over at once; a goal or pace change applies at
    once by the difference in the goals' energy (deliberate, not capped).
  - **How and why** (owner's request): each change is stored with its reasons (`energyChange`): the
    measured expenditure and what it rests on, the goal's kcal, the target that gives, capped or
    floored — or the goal change. Diary: "Ditt energimål ändrades … Varför?" (explanation lazy-loaded);
    Settings: "Nästa steg (vecka N)" and the latest change.
  - **Recipes** delete from the list in Settings (×) and from the recipe's food screen ("Ta bort
    receptet"); the editor's button sat below the fold.
  - **Clear a whole meal** ("Töm måltiden", with a confirmation) next to "Kopiera måltid".
- [x] **M41b Expenditure as arithmetic** — Owner's question (3 320 vs 2 560): the explanation and the
  Settings card now show the intake average of the days that count, the logged days left out, the
  weight trend's energy, and the sum.

- [x] **M41c Swedish and English only** — Owner (2026-11-05): no need for more languages. Danish,
  German, Finnish and Somali removed (packs, changelog entries, tests); stored settings, backups and
  synced settings in them map to Swedish (Danish) or English (the others), so nothing is lost.

## Phase 9 — Simpler to use (M42–M46)

Owner (2026-11-05, free hands): the app feels cluttered and not always straightforward. Audit on a
360 × 640 phone with two weeks of logging and the options on: diary ~3 screens with three links per
meal and a cost line per food; Näringsämnen (7 days) ~7 screens — three advice cards for one question,
all 54 nutrients incl. 9 rows of "–"; Settings ~7 screens, 11 cards, 15 switches, the energy target in
two places. Principle: one job per screen, details on request, hide what has no data, one place per
idea, shorter text; nothing a user relies on disappears — it moves. Each milestone reports page
heights and taps for common tasks, before → after.

- [x] **M42 Calmer diary** — one "⋯" menu per meal (Kopiera / Spara som måltid / Töm) instead of three
  links each; costs as one meal total in the header, not a line per food; one compact row
  "+ Tillskott · + Aktivitet · + Vatten" for what isn't logged today (full cards once something is);
  day actions (Kopiera dag, Inköpslista) in a "⋯" by the date; "Dagen är komplett" only with adaptive
  expenditure on; messages (check-in, energy change) in one slot, one at a time. Target: lived-in
  diary ~3 → ~2 screens; logging a food the same taps.
  Done: 2 012 → 1 424 px (−29 %); the meal's kcal/cost sit under its name so its buttons keep one
  row; a food's price moved to its food screen ("Pris: ~21 kr/kg (typpris) · Ändra"); day actions
  are a link row at the bottom (not by the date: that header is shared with other tabs). Copying or
  saving a meal is one tap more (⋯ first); logging a food is unchanged.
- [x] **M43 Näringsämnen as an answer** — energy and macros, then one ranked "Det här saknas"; one
  advice card for it with two tabs, *Livsmedel* (suggestions) and *Frukt i säsong*; suggestions prefer
  everyday foods and the user's own, with "Visa inte" (no liver pâté first unless eaten); the full
  table under groups that open on tap, nutrients without data hidden with one line saying so; no
  repeat of the diary in the day view. Target: 7 days ~7 → ~2–3 screens.
  Done: 4 403 → 1 884 px (−57 %). The advice card ("Vad du kan äta", tabs Livsmedel / Frukt i
  säsong) sits at the bottom, where the owner wanted the fruit (M40c); "Att tänka på" stays on top as
  the ranked gaps. Groups other than the macros fold behind "8 under målet"; nutrients without data
  are named once ("Inga uppgifter om vitamin K, …, essentiella aminosyror i det du loggat"). Offal and
  blood foods are suggested last unless eaten; "Föreslå inte … igen" per suggestion (synced). The
  day view keeps its macros (not removed: it's the only place with them for a past day's detail).
- [x] **M44 Short, grouped Settings** — a first page of five entries, each its own page: Profil & mål,
  Energimål, Funktioner (every switch, one line each, details on tap), Mina livsmedel/recept/måltider,
  Data, synk & om; Energimål as one three-way choice (Skriv själv / Räkna från profilen / Följ uppmätt
  förbrukning) with the "Varför?" breakdown there — replacing the two overlapping switches; "Anpassa
  mål" in one place. Target: the first page fits one screen.
  Done: the overview is 640 px on a Moto G4 (one screen): five entries with a one-line summary each
  ("2 350 kcal/dag · Räkna från profilen", "3 av 6 på"), the notices on top, version and Nyheter
  below. The pages open in the Settings tab (the tab bar stays; back and the gesture return), 640–1 223
  px each. Energimål is one radio choice of three — the old "Räkna ut automatiskt" box and the
  "Följ uppskattningen" switch are gone, so they can't fight; the profile page ends in a
  "Energimål: … ›" link so a goal change shows its effect. Funktioner: one line per switch, "Läs mer"
  for the details. "Anpassa mål" is only in Näringsämnen.
- [x] **M45 First start and empty states** — the first start asks only sex, age/weight/height and goal,
  then offers the optional features as short choices; empty screens say in one line what to do.
  Done: a "Välkommen!" card on the diary (only with nothing ever logged, no age and not dismissed; it
  yields to the energy note and the check-in) opens "Kom igång": sex, age, weight, height, activity,
  life situation (women: pregnancy changes the targets) and goal, then "Ditt energimål: … kcal/dag,
  räknat från din profil" and the Funktioner list. Skip or "Inte nu" at any point. An empty
  Näringsämnen (day or period) says so in one line with "Till dagboken" and shows the targets without
  "13 under målet"; the diary, Kropp and the library already had one-line empty texts.
- [x] **M46 Polish pass** — shorter notes, one word per concept, one button style per kind of action,
  the search and food screens, dark mode, 200 % text and screen-reader labels re-checked.
  Done: "logga" for food everywhere ("registrera" gone); the typed target is "Energimål per dag"
  ("behov" stays for the estimate); the notice on the Settings overview says where to act; "Av som
  standard" dropped (the switch shows it). Buttons were already one style per kind (primary = save/add
  /done, plain = secondary, small = dismiss). Fixed by looking: radios and checkboxes no longer shrink
  beside long text; a lone field in a two-column row spans it (the goal select was cut off); no second
  "Energimål" heading on its page. axe (light + dark) and 200 % now also cover the Settings overview,
  Profil & mål, Funktioner with details open, the library and the empty 7-day page. M44 review nits done.

## Phase 10 — Everyday flow, deeper nutrition & Iron Notes bridge (M47–M53)

Every milestone keeps Phase 9's rules (one job per screen, details on request, opt-in and off by
default for advice, no extra diary lines unless used) and the performance budget (initial JS ≤ 40 KB
gzip, CSS ≤ 8 KB, food data ≤ 250 KB per file; new screens and strings in lazy chunks).

Revised 2026-11-06 with the owner from the first proposal (M47–M55): seven milestones in order of
everyday value. Moved to "Later": meal-prep leftovers, side-by-side comparison, nutrient ratios
without an NNR target, Iron Notes workouts → activities (see there for why). Held items (M18d, M19c,
M22, M37) stay held until the owner asks.

- [x] **M47 Quick-add energy & macros; an incomplete day can be marked** — eating out shouldn't need a
  permanent custom food, and a half-logged day must not drag the adaptive estimate down.
  - "Snabblogga" in the meal's `⋯` menu and at the bottom of the search: energy (required) and
    optional protein/carbs/fat and name. The values live in a hidden custom food (`deleted` +
    `quick`, one portion = 100 g; micronutrients unknown), removed with its last entry; skipped by
    usage, the usual meal and the shopping list. Editable like any entry.
  - The day mark becomes three-way where it already lives: auto (as today: days under 60 % of the
    typical intake are left out) / complete (always counts) / incomplete (never counts), on the same
    button; `countedDays()` and "Varför?" respect it.
  - Tests: unit (vector, coverage, countedDays with the three states, backup/sync validation), e2e
    (quick entry → totals; mark incomplete → left out of the estimate), axe + 200 %.
  Done: "+ Snabblogga kcal" at the bottom of the search (every meal's "+ Lägg till" leads there; the
  meal's ⋯ only exists once it has food). The values live in a custom food created `deleted` (+
  `quick`): hidden from search and the library in every app version, names, backup, sync, CSV and the
  food screen work unchanged; one portion = 100 g, so "0,5 portion" halves it. Not in usage or the
  shopping list. E% in the diary is of the total energy when the macros explain > 10 % less (else a
  quick entry with only protein showed "100 E%"). The day mark: two chips "Dagen är komplett" /
  "Ofullständig dag" (`DayMark.skip`); an incomplete day neither counts nor shapes the typical intake.
- [x] **M48 Move an entry; add several at once** — "Flytta till…" (date and meal) on the entry's own
  screen, one transaction with tombstones; "Välj flera" in the search: tap rows in Recent/Favourites/
  results at their remembered amounts, then "Lägg till N (… kcal)" logs them in one batch.
  Done: moving needed nothing new — the entry's screen already has Måltid and Datum, and Spara moves
  it (now covered by an e2e test). "Välj flera" (a chip under the search field): rows toggle with ✓
  and an accent edge, each at the amount the food screen would open with (`initialAmount`), the
  selection survives typing, and a sticky "Lägg till N (… kcal)" logs them with one write
  (`addEntries`, usage updated once). Saved meals and the create buttons hide while picking.
- [x] **M49 Richest foods per kcal and per krona** — on a nutrient's screen ("Rikast"), chips Per
  100 g · Per 100 kcal (everyday foods, from `everyday.<hash>.json`) · Per krona (with Matkostnad on;
  own price before typical price, foods without a price left out). Ends the spice-and-powder list.
  Done: Per 100 g · Per 100 kcal · Per 10 kr (round numbers: "11 mg per 10 kr"); per 10 kr pools
  the everyday and richest rows; `perKcal`/`perKrona` in top.ts, pure and tested. Iron per 100 g is
  led by blodbröd and dried turmeric; per 100 kcal brings everyday foods such as raspberries forward.
  No new data files; all in the lazy nutrient screen.
- [x] **M50 Split a logged recipe; pick parts of a saved meal** — "Dela upp i ingredienser" on a logged
  recipe replaces it with its ingredients scaled by `grams / (cookedWeightG ?? totalG)` in one
  transaction (the recipe itself unchanged); "Välj delar" on a saved meal logs a ticked subset.
  Done: the stored recipe's `totalG` already is the finished weight, so share = grams / totalG;
  measures scale too (4 dl → 2 dl), amounts that round to 0 g are left out; one transaction replaces
  the entry (tombstone + new entries, same meal and place). It uses the recipe as it is now (an
  edited recipe splits into its new ingredients) and asks first. "Välj delar" (saved meals with more
  than one food): all ticked, "Lägg till N av M"; counts as using the saved meal.
- [x] **M51 Seasonal supplements** — a supplement can be "Året runt" or "Vinterhalvåret (okt–mar)";
  outside its season it leaves the diary's checklist without being deleted. No vitamin D nudge: the
  advice for supplements depends on the person (Livsmedelsverket), the app doesn't push one.
  Done: "När på året" in the supplement editor (`SupplementInfo.season: 'winter'`, validated in
  backup/sync; older versions drop it and show the supplement all year). `inSeason` gates the
  checklist and the as-needed list; a winter supplement taken anyway still shows that day. When
  nothing else is on the card: "1 vintertillskott tillbaka i oktober." Edited from the library.
- [x] **M52a Food-based goals: wholegrain** — in Näringsämnen a folded "Kostmönster" row with
  wholegrain g/day against 90 g per 10 MJ (NNR 2023; ~70–75 g for women); the `wholegrain` nutrient left the carbohydrates group
  there. Target `wholegrain` in `nnrTargets` (editable like the others).
- [x] **M52b Food-based goals: fruit, vegetables & berries** — second row in Kostmönster: g/day
  against ≥ 500 g. Done without the API: Livsmedelsverket's raw-commodity breakdown per food is
  already fetched for prices (data/raw/prices/slv-ravaror.json, M34). Fruit & vegetables is a
  nutrient (`fruitVeg`, g per 100 g, appended to nutrients.json so stored vectors keep their order),
  so totals, recipes, periods, "Att tänka på", its own screen, the richest lists and suggestions work
  without new code. scripts/fruitveg.mjs: Livsmedelsverket foods sum the as-eaten share of counted
  commodities (a stew counts its 24 % vegetables), USDA by food category. Following
  Livsmedelsverket's newer wording: no potatoes, legumes, juice or jam (not "juice up to 1 dl").
  Scanned/own foods stay unknown (the coverage rule keeps gaps honest). Food data 181 → 190 KB
  gzip. Not done: the optional iron + vitamin C pairing line. No ratio figures without an NNR target.
- [x] **M53 Iron Notes bridge: body measurements and diet phase** — import an Iron Notes backup
  (`app: 'iron-notes'`, `version: 1`) in Utseende, data & om: its `body` entries are generic measures
  (`metricId` → `metrics` with a kind and unit, possibly lb/in), mapped to weight/fat %/waist by kind
  and converted; only dates without that value are filled; a preview before writing; the diet phase
  (`cut`/`maintain`/`build`) offered as the goal. Mirrors Iron Notes' own Iron Log import (its M30).
  Done: no new button — "Importera säkerhetskopia" recognises `app: 'iron-notes'` before Iron Log's
  own format. lib/ironnotes.ts (lazy, pure, tested): measures by kind + name ("Body weight"/"Vikt",
  "Body fat"/"Fett…", "Waist"/"Midja"; a lone weight measure counts), the latest entry of a day,
  Iron Log's ranges, no future dates (Iron Notes stores kg, % and cm; lb/in are display only); `planBody` adds only dates/values Iron Log lacks (re-import:
  nothing). Two confirms: the counts, then the goal (cut → lose, build → gain) via `changeGoal`, the
  profile page's own path (a following target moves with the goal, M41). The newest weight updates
  the profile as when typed.

## Phase 10b — Snabbare (M70, PR #97)

From an outside performance audit (2026-11-11), checked against the code and measured; only what
pays off on the current stack (no binary food format, WebAssembly core or native rewrite: see the
discussion in PR #97).

- [x] **M70 Faster search and start** (PR #97; first called M54, a number the Phase 11 plan had
  already taken) — the search worker kept one index for all foods and threw
  it away whenever the user's own foods changed (a custom food, scan, recipe, quick entry or sync),
  so the next search re-indexed ~10 600 foods; now the databases' index is kept and only the
  user's small one is rebuilt. Matching runs against each distinct word once (5 003 words instead
  of ~86 000 word slots), with the compound split as bits per word: "kycklingbröstfilé" 17.8 →
  3.4 ms, "havregryn" 9.5 → 1.9 ms (desktop, real data; exactly the same results, tested). Start:
  the language pack, the library and today's diary load in parallel and the first paint shows the
  day (diary filled 290 → 225 ms cold, 150 → 95 ms warm on the emulated Moto G4). Picking a food
  no longer copies the food map when it is already there. Not done: merging tiny chunks (it moved
  0.4 KB into the first bundle), dropping `idb` / one startup transaction (small gain).

## Phase 11 — Library ergonomics, recipe & shopping flow, and ecosystem parity (M54–M61)

Every milestone keeps Phase 9's rules (one job per screen, details on request, opt-in and off by
default for advice, no extra diary lines unless used) and the performance budget (initial JS ≤ 40 KB
gzip, CSS ≤ 8 KB, food data ≤ 250 KB per file; new screens and strings in lazy chunks). Earlier
held items (M18d, M19c, M22, M37) and "Later" items stay untouched until the owner asks.

- [x] **M54 Full saved-meal editing & selective copy (`TemplateSheet.tsx`, `CopySheet.tsx`)** — saved
  meals (`MealTemplate`) can currently only be created from a logged diary meal and only allow
  deleting items (`span.entry-static`), while `CopySheet` copies an entire meal/day with no way to
  untick one item and defaults `toDate` to the source day even when browsing a past day.
  - **Saved meals (`TemplateSheet.tsx`, `Settings.tsx`)**: add "+ Skapa måltid" to `SavedMealsCard`
    in Settings; in `TemplateSheet`, make each item row a button opening `FoodDetail` to edit its
    amount/measure (`grams`, `unit`, `qty`), and add "+ Lägg till livsmedel" (opening `FoodSearch`,
    including `Välj flera` multi-pick) so saved meals can be built and adjusted directly.
  - **Selective `CopySheet` ("Kopiera måltid / dag")**: list the source entries as checkboxes (all
    ticked by default, submit button `"Kopiera N (… kcal)"` so whole-meal copy stays one tap); when
    opened from a past day (`date.value !== isoDate(new Date())`, local date), default `toDate` to
    today with an "Idag" chip next to the date input.
  - No DB schema or sync changes; all in lazy `TemplateSheet.tsx`, `CopySheet.tsx`, `Settings.tsx`.
  - Tests: unit (template item update/add, selective `copyEntries`), e2e (create/edit a saved meal in
    Settings; copy a past meal to today with one item unticked), axe + 200 %.
- [x] **M55 Custom foods per portion, copy food to custom & remove custom measures (`FoodEditor.tsx`,
  `FoodDetail.tsx`)** — package labels often state nutrition per piece/portion rather than only per
  100 g, scanned products (`off:*`) with missing micronutrients can't be used as a starting point for
  an editable custom food, and a mistyped custom measure (`userServings`) can't be deleted.
  - **Per-portion entry in `FoodEditor.tsx`**: add an optional serving row (measure name, e.g. `"st"`
    or `"port"`, and weight in g, `0 < g < 100 000`) and a two-way chip **Per 100 g** · **Per
    portion ({g} g)** when the serving weight is set. Stored `per100g` is normalized to per 100 g
    (`val * 100 / g`, rounded to 6 significant digits like recipes) and the measure is saved to
    `userServings` (`putServings`), keeping `CustomFood`, the worker, backup and sync unchanged.
  - **"Skapa eget utifrån detta" (`FoodDetail.tsx`)**: on any non-recipe food (built-in, `off:*` or
    `custom:*`), a plain secondary action opens `FoodEditor` pre-filled with the food's localized
    name, `per100g` values and first household measure so missing micronutrients on a scanned product
    can be filled in locally.
  - **Delete a custom measure (`FoodDetail.tsx`, `state.ts`)**: when the active `unit` on `FoodDetail`
    belongs to `userServings.value.get(ref)`, show a small `"Ta bort mått"` action calling
    `removeServing(ref, unit)` (writes a `servings` tombstone when the last custom measure for `ref`
    is removed so paired devices drop it too).
  - Tests: unit (per-portion → per-100 g normalization, `removeServing` + tombstone), e2e (copy a
    scanned/built-in food to custom with per-portion values; add and remove a custom measure), axe +
    200 %.
- [x] **M56 Recipe from a logged meal, multi-pick ingredients & pasted ingredient lists
  (`RecipeEditor.tsx`, `Diary.tsx`, `src/lib/recipe-paste.ts`)** — cooking by logging ingredients into
  a meal first shouldn't require re-entering them in `RecipeEditor`, and adding 8 ingredients to a
  recipe shouldn't take 8 round trips through `FoodSearch`.
  - **"Spara som recept" in the diary's `⋯` menu**: when a meal has non-recipe food entries, opens
    `RecipeEditor` pre-populated with those entries (`foodRef`, `grams`, `unit`, `qty`); an optional
    checkbox `"Byt ut måltidens rader mot 1 portion av receptet"` replaces those entries with 1
    portion of the new recipe in a single IndexedDB transaction (`replaceEntries`, with tombstones).
  - **"Välj flera" for recipe ingredients (`FoodSearch.tsx`)**: enable the M48 multi-pick chip when
    `pickIngredient` is true so multiple ingredients can be added to `recipeDraft` at their
    usual/initial amounts in one batch.
  - **Paste ingredient list ("Klistra in ingredienser", lazy `src/lib/recipe-paste.ts`)**: in
    `RecipeEditor`, a secondary button opens a textarea accepting lines like `"400 g kycklingfilé"`,
    `"2 dl kokosmjölk"`, `"1,5 msk rapsolja"`, `"2 st ägg"`. A pure local parser extracts quantity
    (incl. `1/2`, `½`, decimal comma/point), unit and food query, resolves the top match via the
    local worker (`searchFoods(q, lang, 'recipe:')`) and `servingsFor(food)`, and shows a preview
    checklist before appending to `recipeDraft`. Nothing leaves the device.
  - Tests: unit (`parseIngredientLines` across Swedish/English units, fractions and fallbacks,
    `replaceEntries` transaction), e2e (save a logged meal as a recipe and replace the meal rows;
    paste a 3-line ingredient list into a recipe), axe + 200 %.
  Done: "Skapa recept" in the meal's "⋯" (a logged recipe comes in as its ingredients), kcal on every
  ingredient, "Klistra in ingredienser" (lib/recipe-paste.ts: each line shown with the food and amount
  it becomes; a food only when its own first word is what the line asks for, else "hittades inte"),
  several ingredients with "+" (M75), plurals ("2 skivor"), deleting recipes, foods and saved meals
  with Ångra instead of `confirm()`, "Ta bort receptet" apart from "Spara". Porridge no longer has dry
  oats' 35 g per dl. Left out: swapping the meal's rows for 1 portion — it rewrites a logged day for
  little gain; the meal's kcal are the same.
- [x] **M57 Meal-level iron + vitamin C pairing & forward-compatible nutrient vectors (`suggest.ts`,
  `backup.ts`)** — completes the optional part of M52 and hardens backup/sync when `nutrients.json`
  grows across versions (M52b review nit #1).
  - **Iron + vitamin C meal pairing (`src/lib/suggest.ts`, `Suggestions.tsx`)**: non-heme iron
    absorption depends on Vitamin C in the *same meal* (Livsmedelsverket / NNR 2023). When
    `settings.suggestions` is on and `iron` is in `g.low` (7/30 days), inspect `periodEntries` by
    `date + meal` (memoised per period key): if the meals supplying ≥ 50 % of the period's plant/
    non-heme iron average < 25 mg `vitC` in the same meal, add one concise pairing line under the
    iron gap in `Vad du kan äta` naming the meal (e.g. lunch) and a Vitamin C food the user eats or a
    staple (paprika, citrus, broccoli, bär).
  - **Forward/backward-compatible vectors (`src/lib/backup.ts`, `src/lib/recipes.ts`)**: trim
    trailing `null`s on `entry.snap`, `customFood.per100g` and `recipe.per100g` / `ing.per100g` when
    exporting backups and building sync payloads (`trimVector`), and allow incoming vectors up to
    `MAX_VECTOR_LEN = 128` in `isVector` (sliced to `NUTRIENTS.length` by `padVector`), so a device
    on an older app version never rejects a backup or WebRTC sync from a newer version that appended
    a nutrient.
  - Tests: unit (meal-level iron + vitC detection, `trimVector` and cross-version `isVector` /
    `padVector` round-trip), e2e (iron gap with low-vitC meals shows the pairing line), axe + 200 %.
  - **Done (2026-12-27): the vectors.** Backups send all vectors without trailing unknowns, sync too but never
    shorter than today's 55 (older versions show "undefined" for what is missing); both read up to
    128 values, dropping the nutrients this version doesn't know. Versions before this one still refuse a
    longer vector. An older device that edits such a food and syncs it back drops the newer nutrient's value.
  - **Left out: the pairing line** (decided in Phase 13): one more piece of advice on a screen just decluttered.
- [x] **M58 Shopping list in the store: edit quantities & search database foods (`ShoppingSheet.tsx`,
  `src/lib/shopping.ts`)** — once a food is on the shopping list, its quantity can't be adjusted
  (e.g. when half is already at home), database foods can't be added directly (only unpriced
  free-text items), and restocking from the last 7 days adds every staple without a checklist.
  - **Inline quantity editor on `ShopItem` (`ShoppingSheet.tsx`)**: tapping a food line's amount (or
    opening its inline editor) lets the user adjust the amount in its shop unit (`kg`, `l`, `st`, `g`)
    and updates `item.grams` (`updatedAt` stamped for sync).
  - **Selective restock from last 7 days ("Välj från senaste 7 dagarna")**: tapping the last-7-days
    restock button opens an inline checklist (all ticked by default, summed per food) so staples
    already at home (oil, salt, oats) can be unticked before adding, while "+ Lägg till N varor"
    stays one tap when everything is wanted.
  - **Add a database food directly**: a "+ Sök livsmedel" button in `ShoppingSheet` opens `FoodSearch`
    in shopping mode (`Välj flera` on by default) so database foods added to the list get automatic
    store-section grouping, household units and typical/own prices.
  - Tests: unit (inline quantity → grams conversion, selective restock aggregation), e2e (edit a
    line's quantity → total cost updates; untick 1 item when restocking from last 7 days; add a
    database food from search), axe + 200 %.
  Done (Phase 14's walkthrough: with costs on, names wrapped letter by letter): the list says what to
  buy, not what was eaten — `lib/shop-name.ts` drops how a food was cooked or analysed from
  Livsmedelsverket's names and turns cooked weights into bought ones for display ("Pasta kokt u.
  salt 500 g" → "Pasta 200 g"; costs still use the logged grams), so boiled and raw egg are one line.
  Name over amount and cost; "⋯" opens amount, price and remove. Restocking is a checklist
  (restaurant dishes and what is listed already unticked). One field at the top adds any text, with
  foods suggested as you type (section, unit and price follow) instead of opening the food search.
  Removing and emptying have Ångra; no `confirm()`.
- [x] **M59 Body log (`Kropp`): tap-to-edit history, delete button & rate-of-change summary
  (`BodyView.tsx`, `LineChart.tsx`, `src/lib/body.ts`)** — fixing a mistyped past weigh-in currently
  requires manually typing its date in `BodyForm` and clearing all three fields to delete it, and the
  chart caption shows a static hint instead of the period's trend change.
  - **Tap any row in `Visa tabell` to load that date into `BodyForm` (`LineChart.tsx`,
    `BodyView.tsx`)**, and when `existing` is loaded in `BodyForm`, show a secondary `"Ta bort"`
    button (calls `saveBody({ date: day, updatedAt: Date.now() })` which writes the deletion
    tombstone and recomputes the profile's latest weight/body fat).
  - **Trend summary on `LineChart`**: when no point is hovered (`!active`) and the window has ≥ 2
    points, show the latest value, the 7-day trend and the trend change over the selected range
    (plus `/vecka` for weight when the span is ≥ 7 days, e.g. `"7-dagarssnitt 79,6 kg (−1,2 kg · −0,4
    kg/v)"`) instead of only the generic pointer hint.
  - Tests: unit (window trend delta and weekly rate across irregular weigh-ins, profile weight
    fallback after deleting latest entry), e2e (tap a table row → edit or delete the weigh-in → chart
    and profile update), axe + 200 %.
- [x] **M60 Activity log editing & recent-activity chips (`ActivitySheet.tsx`, `Diary.tsx`,
  `state.ts`)** — logged activities in `ActivityCard` are static (`span.entry-static`) so fixing the
  duration requires deleting and re-adding, and `ActivitySheet` always resets to walking 30 min.
  - **Edit a logged activity**: in `Diary.tsx` (`ActivityCard`), make each activity row a button
    opening `ActivitySheet` with `activityId`; saving updates the existing `Activity` record in place
    (same `id`, updated `minutes`, `type` and `kcal`, stamped in `meta` for sync) or deletes it.
  - **Recent activities chips (`ActivitySheet.tsx`)**: show up to 3 chips at the top of
    `ActivitySheet` for the user's most recently logged activity types (with their last duration, e.g.
    `"Löpning, medel · 45 min"`), derived from recent `activities` / device-local memory so logging a
    regular session takes two taps.
  - Tests: unit (`updateActivity` recalculating `kcal` and stamping `meta`, recent-activity
    deduplication), e2e (log an activity → tap it in the diary → change minutes → `burnedToday` and
    energy target update; tap a recent-activity chip), axe + 200 %.
- [x] **M61 Update check on resume & library search (`public/sw.js`, `src/main.tsx`,
  `Settings.tsx`)** — an installed PWA/TWA is resumed rather than reloaded, so `sw.js` currently only
  discovers a new version on cold start (fixed in sister app Iron Notes, `0271315`), and `Settings →
  Mina livsmedel, recept & måltider` becomes a long unsearchable scroll once the library grows.
  - **Update check on foreground resume (`public/sw.js`, `src/main.tsx`)**: when `visibilitychange`
    fires with `document.visibilityState === 'visible'` and ≥ 30 minutes (`UPDATE_CHECK_MS`) have
    passed since the last check, post `{ type: 'check' }` to the service worker (`checkForUpdate()`
    fetches `SCOPE` with `cache: 'no-cache'`, runs `storeAppPage` to cache all assets first, and sets
    `UPDATE_MARK` so `updateReady` shows the restart bar) and call `registration.update()`.
  - **Library filter & custom-food delete (`Settings.tsx`)**: in `SettingsPage` (`page ===
    'library'`), show a compact filter input at the top when total items across `MyFoods`, `MyRecipes`
    and `SavedMealsCard` exceed 8, and add a `×` delete button (with confirmation) plus a supplement
    badge on `MyFoods` rows, matching `MyRecipes` (M41).
  - Tests: unit (library filter matching across foods, recipes and saved meals), e2e (`update.spec.ts`
    routing a newer app page on `{ type: 'check' }` → restart bar appears; filter and delete a custom
    food in the library), axe + 200 %.

## Phase 12 — Quality of life (owner, 2026-11-15) (M62–M69)

Owner-approved plan (2026-11-15), from a hands-on walkthrough of the live site on an emulated phone
(360 × 640, sv-SE): logging a breakfast, editing and deleting entries, saved meals, quick add, the
nutrients tab and Settings after skipping the first start. Principles: speed on old phones is a hard
gate, no accounts/analytics/server, advice is opt-in and never preachy, one job per screen. Each
milestone is small, keeps the first bundle within budget and comes with unit/e2e tests and
screenshots. Order of work: M63–M69 first, M62 once the search work in PR #97 has merged (it
changes the same worker/ranking code).

- [x] **M62 Search ranking: plain staples first** (PR #105) — "mjölk" ranks Lättmjölk/Mellanmjölk/Standardmjölk
  above Mjölkchoklad/Mjölkpulver; "ägg" doesn't lead with "Våffla m. ägg"; foods the user has logged
  before rank first; near-duplicate eko/non-eko variants don't crowd the top. Pure ranking logic in
  `src/lib/` with unit tests listing these cases. Done (stacked on #97): lib/rank.ts — Swedish
  compounds name their kind last, so a first word ending with the query (4+ letters: "lättmjölk") is
  a staple of that kind and one only starting with it ("mjölkchoklad") ranks low once the query is a
  whole word; eko twins of a plain food in the results drop; anything logged before gets +10. "ägg"
  already led with "Ägg kokt" in the walkthrough's own screenshot; its three eko twins were the issue.
- [x] **M63 Calories remaining** (PR #98) — the diary's energy card says what is left of the day's target
  (kcal), and protein shows against its target, without opening Näringsämnen. Neutral wording ("kvar",
  "över målet"), no colours of alarm. Done: "1 794 kcal kvar" / "44 kcal över målet" under the bar
  (`leftText`, lib/totals.ts); the protein tile "10 / 50 g" (Näringsämnen's target).
- [x] **M64 Undo and feedback** (PR #99) — deleting an entry offers Undo (today it vanishes at once); logging a
  saved meal says what was added (4 foods landed silently) with Undo; "Töm måltiden" asks in the app's
  own confirm instead of the browser's native `confirm()`. Done: one message at a time above the tab
  bar (`showToast`, 8 s, aria-live); `removeEntries` → `restoreEntries` (same ids, quick foods too).
- [x] **M65 Honest default profile** (PR #100) — "Inte nu" on the welcome card left the user silently as "Kvinna ·
  Har menstruation · 2 000 kcal". Skipping gives clearly labelled standard targets (no invented sex or
  menstruation) with a visible, non-nagging way to set the profile; Settings doesn't present
  defaults as the user's data. Done: `Profile.standard` (the default); targets the higher of women's
  and men's NNR values (lower limit), no Mifflin estimate without a sex; Settings "Ingen profil –
  standardmål"; Näringsämnen's footnote with "Ange profil"; settings v4 moves the untouched old default.
- [x] **M66 Calm nutrients tab** (PR #101) — early in the day "10 under målet" reads as an alarm: judge the day
  against the day so far (or show the count only when it means something), and explain "E%",
  "Kostmönster" and "NNR 2023" in place (a tap or a short gloss). Done: today's groups say "3 av 13
  nådda" (limits passed still said; `lib/group-status.ts`); tapping the diary's macro tiles explains E%;
  Kostmönster opens with a gloss; "NNR 2023" spelled out in the target editor.
- [x] **M67 Portion screen** (PR #102) — "Lägg till" stays reachable without scrolling past the nutrient
  preview. Check that portion memory (M23) pre-selects the amount last used for a food (the
  walkthrough saw 1 dl defaults again): fix with a test if it's a bug, else say so; recents may show
  the last amount. Done: the button sits before the preview. Portion memory works (the walkthrough
  only saw first logs); a corrected amount wasn't remembered — now it is (`correctAmount`). Recents and
  favourites show the amount they open at.
- [x] **M68 Polish batch** (PR #103) — "1 måltider" singular; "Välj delar" flush against the screen edge;
  Snabblogga's macro fields wrap and Energi isn't focused; offline or no-match search says only "Inga
  träffar" (say that online lookup needs a connection when offline); result rows labelled "per 100 g".
  Done, all five. Note: name search is always local (worker); only the barcode lookup needs a
  connection, so the offline line says that. "Per 100 g" is one list title above the results.
- [x] **M69 Quiet backup reminder** (PR #104) — one unobtrusive prompt when about a month of new data has
  piled up since the last export, one tap to export, an off switch; never a streak or a nag. Done: 28
  logged days since the last backup or "Inte nu" → one card last in the diary's message slot (checked
  3 s after start, unique date keys only); device-local settings; switch in Utseende, data & om.

## Phase 13 — Everyday use, round 2 (owner/PM, 2026-11-15) (M71–M74, with M54, M56, M58, M59)

From a second hands-on walkthrough (three weeks of seeded history, the M62 branch, 360 × 640, sv-SE;
`tmp/ux2-log`). The owner made the coordinator product manager: "keep designing and building". Where
an item is already a Phase 11 milestone, that milestone is done here with these specifics folded in
(keeping its number); only new items get new numbers. Phase 11 items not named here (M55, M57, M60,
M61) stay where they are. Order: most felt and safest first, one PR each. Not in this phase (decided):
the iron + vitamin C pairing (M57), install prompts (the browser's), multi-word search ("kaffe med
mjölk").

1. [x] **M71 Bugs from everyday use** (PR #106) — (1) Profil & mål: a number typed into a field and then a select
   changed right away (Aktivitetsnivå, Mål) loses the typed value (repro `s17.mjs`); nothing typed may
   be lost when another control changes. (2) The energy target stayed "Skriv själv" at 2 500 kcal the
   user never typed after the profile was filled: find how and let the target follow the profile unless
   the user really typed one. (3) Restoring a backup doesn't rebuild food usage: "Senaste" and "Samma
   som igår"'s amounts only know what was logged here — rebuild usage from the restored diary. (4) One
   rounding rule per unit: "74,8 / 2 000 kcal" vs integers, "6,66 / 50 g". (5) The in-card "Töm /
   Avbryt" question renders under the floating tab bar. Done: pending typed numbers are committed
   before any other change and saves read the stored profile; `kcalTyped` + `profileUpdate` (a default
   2 000/2 500 target follows the profile — "Man" on the standard profile set 2 500 and nothing switched
   it); `rebuildUsage` after `importAll`; `fmtUnit`; the question scrolls above the tab bar.
2. [x] **M72 Words people type** (PR #107) — everyday words that miss ("knäckebröd", "matbröd", "laxfilé" →
   "Inga träffar"; the database says "Hårt bröd"): a small hand-written synonym map (~100–150 common
   grocery words, found by testing ordinary words against the index), applied in the search worker
   within its budget, unit-tested case by case. Short queries: "öl" must not list "Potatis höst kokt"
   first — two letters match whole words and word starts first.
3. [x] **M73 Undo everywhere** — removing an activity (×); "Samma som igår" (says what was added,
   Ångra); "Dela upp i ingredienser" (in-app question instead of `confirm()`, Ångra). M64's pattern. Done: removing an activity, "Samma som igår" (toast with count and kcal; Ångra
   also restores the foods' use counts) and the split question (in-app, Ångra puts the recipe entry back).
4. [x] **M59 Body log** (Phase 11, with the walkthrough's specifics): rows in the table tap to edit or
   delete (Ångra) instead of re-entering a date with a blank weight; the change since the first entry
   or over the shown period; dates in the user's format, not ISO; the chart visible without scrolling.
5. [x] **M54 Saved meals** (Phase 11, PR #110): edit a saved meal's amounts (and the rest of M54).
6. [x] **M56 Recipes** (Phase 11): "Skapa recept av måltiden" in the meal menu (and the rest of M56);
   ingredient rows show kcal; plural or neutral forms for household units ("2 portioner", "2
   bullar"); the recipe's two red delete buttons separated and aligned so deleting the whole recipe
   can't be hit by mistake.
7. [x] **M58 Shopping list** (Phase 11): "Det du åt de senaste 7 dagarna" becomes a checklist (nothing
   added until confirmed) instead of 30 lines; cooked/raw forms of one food merged where the data
   links them or the name is unambiguous ("Ägg kokt" + "Ägg rått" → Ägg); quantities in buyable terms
   where a package size is known; a custom food without a price says so. No recipe-to-shopping planner.
8. [x] **M74 Suggestions in everyday foods** — for Livsmedelsverket's foods the candidates are a list of
   ordinary groceries as they are eaten, with a portion people take (`data/groceries.txt`; the build
   stops on a name that is gone). Before: every food with a household measure, so egg yolk, flour and
   liver pâté won, and fish, beans, nuts and most vegetables, which have none, could never appear.
   Ranked by what a portion gives, tempered by its energy, instead of per kcal; the user's own foods
   first when they help. The three largest gaps with two foods each, no food twice; "2 st", "1 glas"
   instead of grams, and the food opens at that amount. The energy estimate is explained in plain
   words, with the formula's name on tap.

## Phase 14 — The daily loop (owner, 2026-12-26: "make it as good as you can") (M75–M78)

From a third hands-on walkthrough (four weeks of seeded history, costs and suggestions on, 360 × 720,
light and dark). The finding: the app does a lot, but logging food — done ten times a day — took a
scroll and three taps per food. Order: M75, then the open Phase 11/13 milestones M58, M56, M74, M55,
M60, M61 with this walkthrough's specifics, M76, and a release (M77). One PR each, stacked.

- [x] **M75 Log in two taps** — "+" in the middle of the tab bar, on every tab, opens the search for
  the meal of the hour (a past day: the first meal without food); the meal is changed with chips. In
  every food list one rule: the row says an amount, "+" adds exactly that and stays for the next food
  (Ångra in the toast, a bar with the sum and "Klar"), tapping the row opens it to change the amount.
  This replaces "Välj flera" and "Välj delar" as modes. "Ofta till middag" first (lib/often.ts: the
  last four weeks' entries of that meal, recent days and the same kind of day weigh more, at that
  meal's usual amount); "Vanliga livsmedel" for someone new. The keyboard no longer opens over the
  lists. Offal not logged before ranks after ordinary cuts ("kyckling" gave gizzard, liver and heart
  before thigh). A usual two-food dinner: scroll + 7 taps → 4 taps with "Klar".
- [x] **M76 Kropp: weigh in at once** (with M78) — the weight and "Spara" on one line, the last value as
  the hint, today assumed; "Annat datum, fett eller midja" opens the rest (open by itself for another
  day or when the day has them). The chart is in view without scrolling.
- [x] **M78 A calmer app** (owner, 2026-12-26: "declutter the app", "improve the ui design") — the M29
  themes keep their character (big light number, gradient bar, glow, floating bar) with less on top:
  one accent colour for everything that acts (no black pills beside teal ones); the glow only at the
  top; buttons are tints, so they show on white cards; fewer boxes: nutrient groups are lines in one
  card, water/activity and the day's mark lie on the page. Nothing said twice: no "ENERGI 40 %" over
  "1 486 kcal kvar", E% only when the macros are tapped, the meal's "+" is one round button, the
  amount follows the food's name so the kcal keep one column, no meal field when adding (it is chosen
  in the search). Diary with a full day: 1 616 → 1 420 px.
- [x] **M77 Release 1.8.0** — version, "Nyheter" for Phases 9–15, twa-manifest.

## Phase 15 — Like a native app (owner, 2026-12-26: "make the app feel native to android … as fast as a native app or faster … make the design look better") (M79–M81)

Order: M79 → M80 → M81, then the rest of Phase 14 (M55, M60, M61, release M77). One PR each, stacked.

- [x] **M79 Instant start** — the last diary is on screen before the code has loaded, a tap on it counts,
  and the app itself starts sooner. Cold start with 4 weeks of data, lab Chrome with a slowed CPU:
  first picture 408 → 160 ms (6× slower) and 932 → 352 ms (15×); usable 331 → 278 and 732 → 702 ms.
  Not measured on a real phone; Chrome's own start inside the Android app comes on top.
- [x] **M80 Native Android feel** — sheets slide in and what is under them slides back (transform and
  opacity only; not with "reduce motion"); every control answers the finger; back goes from any tab to
  the diary, then out; each tab keeps its place, and tapping the tab shown goes to its top; swipe sideways
  to change the day; no text selection by holding, no pull-to-reload; drawn icons instead of characters,
  and an icon with a label on every tab. The app's splash fades in 120 ms instead of 300 (needs the next APK).
- [x] **M81 Design pass** — every screen, light and dark. Headers are solid, without a line, and carry on
  the page's glow, which fades in below the status bar; titles to the left on every screen, one header on
  Settings' pages instead of two; own checkboxes and select arrows; round plain buttons for remove; the
  "Ångra" message as a dark snackbar (light at night); the meal's menu as chips.
- [x] **M82 Lighter first bundle** — what only later screens use of the state and the store loads with them
  (`state-later.ts`, `lib/db-later.ts`): 38.0 → 34.3 KB. Less to fetch on a first visit and after an update;
  an ordinary start is as fast as before (its code is already compiled).
- [x] **M83 Finish** — five small things from a walkthrough: the app's own × in search fields; labels that
  wrap aren't indented; salt over the limit isn't also said as sodium; a new supplement asks for vitamin D
  first and EPA/DHA last; air above "När på året".
  The build also fails if the start pulls in the later files of M82.
- [x] **M84 Small phones and large text** — at 320 px, and at 360 px with Android's text at 130 % (277 px),
  the tab bar's words no longer break, the period and meal rows stay on one line, and the macros wrap
  instead of running into each other.
- [x] **M85 Editors tidied** — a nutrient's page says "Idag" or "tors 10 dec. – Idag" instead of raw dates;
  one label size in the recipe form; the activity's minutes on one line; air above two cramped fields.
- [x] **M86 Old days** — "Idag" in the heading opens the phone's own calendar, to go to any day (before: one
  tap per day); on another day the heading goes back to today, as before. A day more than 300 days away says
  its year (review of M85).
- [x] **M87 Past midnight** — in an app left open, a tap on "Idag" goes to the new day (review of M86).
  Android: `appVersion`, the field Bubblewrap reads, is in twa-manifest.json, and the release steps in
  android/README.md.
- [x] **M88 Mark and delete several foods** (owner, 2026-12-27) — hold a logged food to mark it, tap others,
  "Ta bort" deletes them together, with "Ångra". Works across the day's meals. Back, × or unmarking the last one
  ends it; "Markera flera" in a meal's menu does the same without holding. Also: at the narrowest widths the
  measure list on a food's page no longer runs off the screen.
- [x] **M89 Rosa molnen** (owner, 2026-12-27, chosen from about 180 drawn designs) — the diary opens on a sunset:
  the sun rises at 0 kcal, travels an arc over pink clouds and has gone down over the sea when the target is
  reached. What is left is the big number; what is eaten is beside the macros. The day's meals are one card, each
  with its own colour, the time it was eaten and, while empty, when it usually is. The same colours on every
  screen, dark (evening) and light (morning), replacing Hologram and Daylight.

## Later — ideas, not scheduled

Owner's call (2026-10-15): not relevant at this stage; kept here so the thinking isn't lost.

- **Meal-prep leftovers ("Matlådor")** (from the Phase 10 proposal): a portion counter on a recipe,
  counted down as portions are logged. Parked: a counter changed on two synced devices needs conflict
  rules for modest gain.
- **Side-by-side food comparison**: overlaps with "Vad händer om" and the swap suggestions.
- **Potassium : sodium and omega-6 : omega-3 ratios**: NNR 2023 sets no target for them.
- **Iron Notes workouts → activities**: Iron Notes' sets carry no time span (only an `order` stamp,
  and routine sets are created together), so session length and kcal would be guesses, and would
  double-count activities logged by hand.

- **Athlete option (was M39 "Träningsdagar")** — an opt-in mode for people who train a lot:
  training/rest-day energy targets (the weekly total stays the same, carbohydrates carry most of the
  shift; a choice next to today's "Lägg till förbränd energi"), protein per main meal (~0.3–0.4 g/kg),
  a training-day card with the user's own foods before/after longer sessions; training days from
  logged activities (≥ 20 min) and an optional weekly schedule. Initial JS ≈ +0.2 KB, the rest lazy.

