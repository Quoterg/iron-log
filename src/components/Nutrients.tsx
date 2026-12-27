import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addDays, entriesBetween, isoDate, type Entry } from '../lib/db';
import { recentLoggedDates } from '../lib/db-later';
import { fmt, nutrientName, t } from '../lib/i18n';
import { NUTRIENT_INDEX, NUTRIENTS } from '../lib/nutrients';
import { averagePerDay, coverage, dailyTotals, gaps, knownNutrients, MIN_COVERAGE, streak, type Gap } from '../lib/report';
import { goTab, open } from '../nav';
import { date, dayTotals, ensureFoods, entries as dayEntries, foods, recipes, settings, supplementRefs, targets } from '../state';
import { periodCache } from '../state-later';
import { ensurePriceBook, priceBook } from '../lib/cost';
import { lazyView } from '../lazy';
import { NutrientGroups } from './NutrientGroups';

/** Foods and swaps for the period's shortfalls (opt-in, M27): loaded only when switched on. */
const suggestions = lazyView(() => import('./Suggestions'));
/** Fruit in season for the period's shortfalls (opt-in, M40). */
const fruitView = lazyView(() => import('./FruitCard'));

const PERIODS = [1, 7, 30] as const;
type Period = (typeof PERIODS)[number];

/**
 * Nutrients for the selected day, or the average per logged day over the last 7 / 30 days
 * (ending on the selected day), with gaps vs. targets. Tap a nutrient for its top foods.
 */
export default function Nutrients() {
  const [period, setPeriod] = useState<Period>(1);
  const [periodEntries, setPeriodEntries] = useState<Entry[] | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const to = date.value;
  const from = addDays(to, -(period - 1));

  useEffect(() => {
    let live = true;
    const today = isoDate(new Date());
    void recentLoggedDates(today).then((d) => live && setDays(streak(d, today)));
    return () => void (live = false);
  }, [dayEntries.value.length]);

  useEffect(() => {
    // Never show the previous period's numbers under the new period's label.
    setPeriodEntries(null);
    if (period === 1) return;
    let live = true;
    void entriesBetween(from, to).then(async (list) => {
      await ensureFoods(list.map((e) => e.foodRef));
      if (!live) return;
      periodCache.value = { key: `${from}|${to}`, entries: list };
      setPeriodEntries(list);
    });
    return () => void (live = false);
  }, [period, to, dayEntries.value]);

  const report = useMemo(() => {
    // With no entries everything is simply 0 of target; "unknown" only means no logged food reports it.
    const known = (list: Entry[]) => (list.length ? knownNutrients(list, foods.value) : undefined);
    if (period === 1) return { amounts: dayTotals.value, known: known(dayEntries.value), covered: undefined, perDay: null };
    if (!periodEntries) return null;
    const perDay = dailyTotals(periodEntries, foods.value);
    // Shortfalls are only listed for nutrients the period's food mostly reports (see coverage()).
    const covered = coverage(periodEntries, foods.value).map((c) => c >= MIN_COVERAGE);
    return { amounts: averagePerDay(perDay), known: known(periodEntries), covered, perDay };
  }, [period, periodEntries, dayTotals.value, dayEntries.value, foods.value]);
  const amounts = report?.amounts ?? null;
  // Nothing logged in the period (M45): one line on what to do, the targets without statuses.
  const empty = period === 1 ? dayEntries.value.length === 0 : report?.perDay?.size === 0;
  const perDay = report?.perDay ?? null;
  const g = useMemo(
    () => (report && period !== 1 && perDay?.size ? gaps(report.amounts, targets.value, report.covered) : null),
    [report, targets.value],
  );
  // Fruit in season (M40) covers everything fruit can give that is below target, not only clear gaps —
  // also where part of the logged food lacks data (scanned products often have no vitamins): the card
  // says so instead of claiming there is no shortfall (owner's report, M40d).
  const short = useMemo(
    () => (settings.value.fruit && report && period !== 1 && perDay?.size ? gaps(report.amounts, targets.value, report.known, 1).low : null),
    [report, targets.value, settings.value.fruit],
  );
  const label = (key: string) => nutrientName(NUTRIENTS[NUTRIENT_INDEX[key]]);
  // Food cost over the period (M38, with Matkostnad on): per day, per week, per 30 days.
  const costsOn = !!settings.value.costs;
  useEffect(() => void (costsOn && ensurePriceBook()), [costsOn]);
  const book = costsOn && period !== 1 ? priceBook.value : null;
  const cost = useMemo(
    () => (book && periodEntries ? book.period(periodEntries.filter((e) => !supplementRefs.value.has(e.foodRef)), recipes.value) : null),
    [book, periodEntries, recipes.value, supplementRefs.value],
  );

  return (
    <>
      <div class="chips" role="group" aria-label={t('periodLabel')}>
        {PERIODS.map((p) => (
          <button key={p} class={period === p ? 'chip on' : 'chip'} aria-pressed={period === p} onClick={() => setPeriod(p)}>
            {p === 1 ? t('periodDay') : t(p === 7 ? 'period7' : 'period30')}
          </button>
        ))}
      </div>
      {/* One line instead of two (M43): what the averages rest on, and the streak. */}
      {empty && (
        <section class="card">
          <p>{t(period === 1 ? 'nutrientsEmptyDay' : 'nutrientsEmptyPeriod')}</p>
          <button class="btn" onClick={() => goTab('diary')}>
            {t('toDiary')}
          </button>
        </section>
      )}
      {!empty && ((period !== 1 && perDay) || (days != null && days > 1)) && (
        <p class="muted small">
          {[
            period !== 1 && perDay ? t('averageNote').replace('{n}', String(perDay.size)).replace('{d}', String(period)) : '',
            days != null && days > 1 ? t('streak').replace('{n}', String(days)) : '',
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
      {book && cost && <p class="small period-cost">{book.periodText(cost, period)}</p>}
      {g && (g.low.length > 0 || g.high.length > 0) && (
        <section class="card">
          <h2>{t('insights')}</h2>
          {g.low.length > 0 && (
            <p class="small">
              <b>{t('lowNutrients')}:</b>{' '}
              {g.low.slice(0, 6).map((x, i) => (
                <span key={x.key}>
                  {i > 0 && ', '}
                  <button class="link inline" onClick={() => open({ kind: 'contributors', key: x.key, from, to })}>
                    {label(x.key)} {fmt(x.ratio * 100)} %
                  </button>
                </span>
              ))}
            </p>
          )}
          {g.high.length > 0 && (
            <p class="small warn">
              <b>{t('overLimit')}:</b>{' '}
              {g.high.slice(0, 6).map((x, i) => (
                <span key={x.key}>
                  {i > 0 && ', '}
                  <button class="link inline" onClick={() => open({ kind: 'contributors', key: x.key, from, to })}>
                    {label(x.key)} {fmt(x.ratio * 100)} %
                  </button>
                </span>
              ))}
            </p>
          )}
        </section>
      )}
      {amounts ? (
        <NutrientGroups compact empty={empty} partial={period === 1 && to === isoDate(new Date())} amounts={amounts} known={report?.known} onSelect={(key) => open({ kind: 'contributors', key, from, to })} />
      ) : (
        <p class="muted center">{t('loading')}</p>
      )}
      <button class="btn wide" onClick={() => open({ kind: 'targets' })}>
        {t('adjustTargets')}
      </button>
      {settings.value.profile.standard ? (
        <p class="muted small">
          {t('standardNote')}{' '}
          <button class="link inline" onClick={() => (goTab('settings'), open({ kind: 'settings', page: 'profile' }))}>
            {t('standardSet')}
          </button>
        </p>
      ) : (
        <p class="muted small">{t('targetsNote')}</p>
      )}
      {/* Last on the 7- and 30-day pages (owner, M40b), one card for "what could I eat" (M43). */}
      {report && <Advice foods={settings.value.suggestions && g && g.low.length > 0 ? g.low : null} fruit={short} amounts={report.amounts} covered={report.covered} />}
    </>
  );
}

type Tab = 'foods' | 'fruit';

/**
 * What to eat for the gaps (M43): the food suggestions (M27) and the fruit in season (M40) in one card,
 * as two tabs when both are on.
 */
/** The tab last chosen: kept when the period changes (which remounts the card). */
let lastTab: Tab = 'foods';

function Advice(p: { foods: Gap[] | null; fruit: Gap[] | null; amounts: number[]; covered?: boolean[] }) {
  const tabs = [p.foods && ('foods' as const), p.fruit && ('fruit' as const)].filter(Boolean) as Tab[];
  const [tab, setTabState] = useState<Tab>(lastTab);
  // A tab once opened stays mounted (hidden), so switching back doesn't recompute it.
  const opened = useRef(new Set<Tab>());
  if (!tabs.length) return null;
  const shown = tabs.includes(tab) ? tab : tabs[0];
  opened.current.add(shown);
  const setTab = (x: Tab) => {
    lastTab = x;
    setTabState(x);
  };
  return (
    <section class="card advice">
      <h2>{t('adviceTitle')}</h2>
      {tabs.length > 1 && (
        <div class="chips" role="group" aria-label={t('adviceTitle')}>
          {tabs.map((x) => (
            <button key={x} class={shown === x ? 'chip on' : 'chip'} aria-pressed={shown === x} onClick={() => setTab(x)}>
              {t(x === 'foods' ? 'adviceFoods' : 'adviceFruit')}
            </button>
          ))}
        </div>
      )}
      {p.foods && opened.current.has('foods') && (
        <div hidden={shown !== 'foods'}>
          <suggestions.Lazy embedded low={p.foods} amounts={p.amounts} />
        </div>
      )}
      {p.fruit && opened.current.has('fruit') && (
        <div hidden={shown !== 'fruit'}>
          <fruitView.Lazy embedded low={p.fruit} amounts={p.amounts} covered={p.covered} />
        </div>
      )}
    </section>
  );
}
