import { Icon } from './Icon';
import { useEffect, useState } from 'preact/hooks';
import { lazyView } from '../lazy';
import { ensurePriceBook, priceBook, type Cost } from '../lib/cost';
import { entryVector, isoDate, MEALS, type Entry } from '../lib/db';
import { activityName, amountText, fmt, fmtAmount, lang, nutrientName, t, unitLabel } from '../lib/i18n';
import { foodName, NUTRIENT_INDEX, NUTRIENTS, value } from '../lib/nutrients';
import { energySplit } from '../lib/totals';
import { holdable } from '../motion';
import { mark, marking, open, stopMarking } from '../nav';
import {
  activityTypes, addWater, backupReminder, backupState, burnedToday, checkBackupReminder, clock, date, dayActivities, dayState,
  dayTotals, dayWater, dismissUsual, entries, foods, logUsual, markBackedUp, notice, prevEntries, recipes,
  removeActivity, removeEntries, restoreActivity, repeatYesterday, restoreEntries, settings, showToast, snoozeBackupReminder,
  supplementRefs, supplements, takeSupplement, targets,
  markDay, toggleSupplementTaken, updateSettings, updateReady, usage, usual, usualAt, usualState,
} from '../state';
import { inSeason, scheduledOn, timeRank } from '../lib/supplements';
import { pickUsual } from '../lib/usual';
import { clockText, mealTimes } from '../lib/meal-times';
import { isoWeek, previousWeek } from '../lib/checkin';
import { Sunset } from './Sunset';

export function Diary() {
  // The meal whose menu (the dots) is open (M42: one menu instead of three links per meal).
  const [menu, setMenu] = useState<string | null>(null);
  // The meal being cleared: "Töm måltiden" asks in place, not in the browser's dialog (M64).
  const [clearing, setClearing] = useState<string | null>(null);
  const [gloss, setGloss] = useState(false);
  // The backup reminder is checked once, a few seconds after start (M69): never on the first paint.
  useEffect(() => {
    const id = setTimeout(() => void checkBackupReminder(), 3000);
    return () => clearTimeout(id);
  }, []);
  // Another day: what was marked is no longer on screen.
  useEffect(() => stopMarking, [date.value]);
  const marked = marking.value;
  const tot = dayTotals.value;
  const g = (k: string) => tot[NUTRIENT_INDEX[k]];
  const tg = targets.value;
  const split = energySplit(g('protein'), g('carbs'), g('fat'), g('alcohol'), g('kcal'));
  // "Your usual": one card at most, on an empty meal of today (lib/usual.ts).
  const now = new Date(clock.value);
  const isToday = date.value === isoDate(now);
  // When each meal was eaten (M89), as far as the logging tells.
  const at = mealTimes(date.value, entries.value.filter((e) => !supplementRefs.value.has(e.foodRef)));
  const usualMeal =
    isToday
      ? pickUsual(usual.value, (m) => !entries.value.some((e) => e.meal === m && !supplementRefs.value.has(e.foodRef)), usualState.value, date.value, now)
      : null;

  // Food cost (M34, opt-in): the prices load when the app is idle after start (main.tsx), or right
  // away when the setting is turned on (Settings); this is the fallback, e.g. turned on by sync.
  const costsOn = !!settings.value.costs;
  useEffect(() => {
    if (!costsOn) return;
    const id = setTimeout(ensurePriceBook, 4000);
    return () => clearTimeout(id);
  }, [costsOn]);
  const book = costsOn ? priceBook.value : null;
  // Each entry's cost once per render (recipes by ref).
  const costs = new Map<string, Cost | null>();
  if (book) {
    const recipeOf = new Map(recipes.value.filter((r) => !r.deleted).map((r) => [r.ref, r]));
    for (const e of entries.value) costs.set(e.id, book.entryCost(e, recipeOf.get(e.foodRef)));
  }
  const costOf = (e: Entry) => costs.get(e.id) ?? null;
  const dayCost = book ? book.sum(entries.value.filter((e) => !supplementRefs.value.has(e.foodRef)).map(costOf)) : null;

  return (
    <>
      <section class="summary">
        <Sunset eaten={g('kcal')} goal={tg.kcal?.min ?? tg.kcal?.max ?? null} past={date.value < isoDate(new Date())} />
        <div class="sea">
        {settings.value.addBurnedToTarget && burnedToday.value > 0 && (
          <p class="muted small">{t('targetInclActivity').replace('{kcal}', fmt(burnedToday.value))}</p>
        )}
        {/* Tapping them shows each one's share of the energy (E%) and explains it (M66, M78). */}
        <button type="button" class="macros" aria-expanded={gloss} onClick={() => setGloss(!gloss)}>
          <span class="macro m-kcal">
            <span class="macro-val num">{fmt(Math.round(g('kcal')))}</span>
            <span class="macro-lbl">{t('kcalEaten')}</span>
          </span>
          {(['protein', 'carbs', 'fat'] as const).map((k) => (
            <span class={`macro m-${k}`} key={k}>
              {/* Protein against its target (M63): the one macro people aim for, without opening Näringsämnen. */}
              <span class="macro-val num">
                {k === 'protein' && tg.protein?.min ? t('ofTarget').replace('{n}', fmt(g(k))).replace('{target}', fmt(tg.protein.min)) : `${fmt(g(k))} g`}
              </span>
              <span class="macro-lbl">{nutrientName(NUTRIENTS[NUTRIENT_INDEX[k]])}</span>
              {gloss && <span class="macro-pct num">{Math.round(split[k] * 100)} E%</span>}
            </span>
          ))}
        </button>
        {gloss && <p class="muted small macro-gloss">{t('ePctGloss')}</p>}
        {dayCost && <p class="muted small day-cost">{t('dayCost').replace('{kr}', book!.text(dayCost))}</p>}
        </div>
      </section>
      {updateReady.value && <UpdateBar />}
      {notice.value && (
        <p class="small warn pad" role="status">
          {notice.value}
        </p>
      )}
      {/* One message at a time (M42): the energy target's change (M35/M41), the weekly check-in, the first start (M45). */}
      {energyNoteDue(now) ? (
        <EnergyNote now={now} />
      ) : settings.value.checkin && date.value === isoDate(now) && settings.value.checkinSeen !== previousWeek(date.value).key ? (
        <section class="card checkin-teaser">
          <span>{t('checkinReady')}</span>
          <button class="btn small" onClick={() => open({ kind: 'checkin' })}>
            {t('checkinShow')}
          </button>
        </section>
      ) : welcomeDue() ? (
        <section class="card welcome">
          <p>{t('welcomeText')}</p>
          <div class="row">
            <button class="btn primary" onClick={() => open({ kind: 'welcome' })}>
              {t('welcomeStart')}
            </button>
            <button class="btn" onClick={() => void updateSettings({ welcomed: true })}>
              {t('notNow')}
            </button>
          </div>
        </section>
      ) : (
        backupReminder.value && !backupState.value.backupReminderOff && <BackupCard />
      )}

      {MEALS.map((meal) => {
        const list = entries.value.filter((e) => e.meal === meal && !supplementRefs.value.has(e.foodRef));
        const kcal = list.reduce((s, e) => s + entryKcal(e), 0);
        const mealCost = book && list.length ? book.sum(list.map(costOf)) : null;
        const u = usual.value[meal];
        const showUsual = usualMeal === meal;
        // Else, an empty meal that was logged the day before: offer it again in one tap.
        const prev = list.length || showUsual ? [] : prevEntries.value.filter((e) => e.meal === meal && !supplementRefs.value.has(e.foodRef));
        return (
          <section class={`card meal at-${meal}`} key={meal}>
            <header class="meal-head">
              {/* The name with its kcal (and cost) below it, so the buttons keep one row (M42). */}
              <div class="meal-title">
                <h2>{t(meal)}</h2>
                {list.length > 0 ? (
                  <span class="num muted small">
                    {at[meal] != null && `${clockText(at[meal]!)} · `}
                    {fmt(kcal)} kcal
                    {mealCost && ` · ${book!.text(mealCost)}`}
                  </span>
                ) : (
                  isToday && usualAt.value[meal] != null && <span class="num muted small">{t('usuallyAt').replace('{time}', clockText(usualAt.value[meal]!))}</span>
                )}
              </div>
              {list.length > 0 && (
                <button
                  class="btn icon quiet"
                  aria-label={t('mealActions').replace('{meal}', t(meal))}
                  aria-expanded={menu === meal}
                  onClick={() => setMenu(menu === meal ? null : meal)}
                >
                  <Icon name="more" size={20} />
                </button>
              )}
              <button class="btn icon" aria-label={`${t('addFood')}: ${t(meal)}`} onClick={() => open({ kind: 'search', meal })}>
                <Icon name="plus" size={22} />
              </button>
            </header>
            {menu === meal && list.length > 0 && (
              <div class="links meal-menu">
                <button class="link" onClick={() => (setMenu(null), open({ kind: 'copy', meal }))}>
                  {t('copyMeal')}
                </button>
                <button class="link" onClick={() => (setMenu(null), open({ kind: 'template', meal }))}>
                  {t('saveAsMeal')}
                </button>
                <button class="link" onClick={() => (setMenu(null), open({ kind: 'recipe', from: meal }))}>
                  {t('mealToRecipe')}
                </button>
                {/* Also what holding a food does (M88), for those who can't hold or don't know. */}
                <button class="link" onClick={() => (setMenu(null), mark())}>
                  {t('markFoods')}
                </button>
                {/* The whole meal at once (M41) instead of one entry at a time; asked in place (M64). */}
                <button class="link" onClick={() => (setMenu(null), (clearingShown = null), setClearing(meal))}>
                  {t('clearMeal')}
                </button>
              </div>
            )}
            {clearing === meal && list.length > 0 && (
              // Scrolled into view above the floating tab bar (M71: it opened half under it).
              <div class="confirm-row" role="group" aria-label={t('clearMeal')} ref={(el) => {
                if (el && clearingShown !== meal) {
                  clearingShown = meal;
                  el.scrollIntoView({ block: 'nearest' });
                }
              }}>
                <span>{t('clearMealConfirm').replace('{meal}', t(meal).toLowerCase()).replace('{n}', String(list.length))}</span>
                <div class="row">
                  <button
                    class="btn small danger"
                    onClick={async () => {
                      setClearing(null);
                      const removed = await removeEntries(list.map((e) => e.id));
                      showToast(t('toastCleared').replace('{meal}', t(meal)).replace('{n}', String(removed.entries.length)), () => restoreEntries(removed));
                    }}
                  >
                    {t('clearMealDo')}
                  </button>
                  <button class="btn small" onClick={() => setClearing(null)}>
                    {t('clearMealNo')}
                  </button>
                </div>
              </div>
            )}
            {showUsual && (
              <div class="usual">
                <button class="usual-log" onClick={() => void logUsual(meal)}>
                  <span class="entry-name">
                    {t('usualMeal')}: {u!.items.map((i) => name(i.foodRef)).join(', ')}
                  </span>
                  <span class="num">{fmt(u!.kcal)} kcal</span>
                </button>
                <button class="btn icon quiet" aria-label={t('notNow')} title={t('notNow')} onClick={() => dismissUsual(meal)}>
                  <Icon name="close" size={18} />
                </button>
              </div>
            )}
            {/* Costs: the meal's total in its header (M42); a food's own price is on its food screen. */}
            {list.length > 0 && (
              <ul class="entries">
                {list.map((e) => (
                  <li key={e.id}>
                    {/* Held: marked, and from then on a tap marks or unmarks (M88). */}
                    <button
                      class={marked?.has(e.id) ? 'entry marked' : 'entry'}
                      aria-pressed={marked ? marked.has(e.id) : undefined}
                      {...holdable(
                        () => (marking.value ? mark(e.id) : open({ kind: 'food', ref: e.foodRef, entryId: e.id })),
                        () => mark(e.id),
                      )}
                    >
                      {marked && <span class="tick">{marked.has(e.id) && <Icon name="check" size={16} />}</span>}
                      {/* The amount follows the name, so long names wrap and the numbers keep their column (M78). */}
                      <span class="entry-main">
                        <span class="entry-name">{name(e.foodRef)}</span> <span class="num muted small">{amountText(e)}</span>
                      </span>
                      <span class="num">{fmt(entryKcal(e))} kcal</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {prev.length > 0 && (
              <button class="link" onClick={() => void repeatYesterday(meal)}>
                ↻ {t('sameAsYesterday')} · {fmt(prev.reduce((s, e) => s + entryKcal(e), 0))} kcal
              </button>
            )}
          </section>
        );
      })}
      {/* Supplements, activity and water as full cards only once used (M42); else one row to start them. */}
      {supplements.value.length > 0 && <SupplementCard />}
      {dayActivities.value.length > 0 && <ActivityCard />}
      {dayWater.value > 0 && <WaterCard />}
      <MoreToLog />
      {settings.value.adaptive && entries.value.length > 0 && (
        // Complete: always counts in the estimate; incomplete (M47): never; neither: automatic.
        <div class="chips day-done" role="group" aria-label={t('dayMarkLabel')}>
          {([['complete', t('dayComplete')], ['skip', t('dayIncomplete')]] as const).map(([m, label]) => (
            <button key={m} class={dayState.value === m ? 'chip on' : 'chip'} aria-pressed={dayState.value === m} onClick={() => void markDay(m)}>
              {dayState.value === m ? '✓ ' : ''}
              {label}
            </button>
          ))}
        </div>
      )}
      {entries.value.length === 0 && <p class="muted center">{t('emptyDay')}</p>}
      <div class="links day-links">
        {entries.value.length > 0 && (
          <button class="link" onClick={() => open({ kind: 'copy' })}>
            {t('copyDay')}
          </button>
        )}
        <button class="link" onClick={() => open({ kind: 'shopping' })}>
          {t('shoppingList')}
        </button>
      </div>
    </>
  );
}

/** A new version is ready (M39): on the diary under the sky, on the other tabs under the header. */
export const UpdateBar = () => (
  <p class="update-bar" role="status">
    <span>{t('updateReady')}</span>
    <button class="btn small" onClick={() => location.reload()}>
      {t('restart')}
    </button>
  </p>
);

/** While foods are marked (M88): how many, delete them, or stop. In the tab bar's place, near the thumb. */
export function MarkBar() {
  const list = entries.value.filter((e) => marking.value?.has(e.id));
  return (
    <div class="tabs mark-bar" role="toolbar" aria-label={t('markFoods')}>
      <button class="btn icon quiet" aria-label={t('clearMealNo')} onClick={stopMarking}>
        <Icon name="close" />
      </button>
      <span role="status">{list.length ? t('markedCount').replace('{n}', String(list.length)) : t('markHint')}</span>
      <button
        class="btn danger"
        disabled={!list.length}
        onClick={async () => {
          stopMarking();
          const removed = await removeEntries(list.map((e) => e.id));
          const text = list.length > 1 ? t('toastDeletedMany').replace('{n}', String(list.length)) : t('toastDeleted').replace('{name}', name(list[0].foodRef));
          showToast(text, () => restoreEntries(removed));
        }}
      >
        {t('remove')}
      </button>
    </div>
  );
}

/**
 * The quiet backup reminder (M69): one card, last in the message slot, after about a month of logging
 * with no backup on this device. One tap saves it; "Inte nu" waits another month; Settings turns it off.
 */
function BackupCard() {
  return (
    <section class="card checkin-teaser backup-note">
      <span>{backupState.value.backupAt ? t('backupDueSince') : t('backupDueNever')}</span>
      <div class="row">
        <button
          class="btn small primary"
          onClick={async () => {
            try {
              const { saveBackup } = await import('../lib/export-backup');
              await saveBackup();
            } catch {
              showToast(t('backupFailed')); // nothing marked: the card stays
              return;
            }
            markBackedUp();
          }}
        >
          {t('backupSave')}
        </button>
        <button class="btn small" onClick={() => snoozeBackupReminder()}>
          {t('notNow')}
        </button>
      </div>
    </section>
  );
}

/** The meal whose clear question was last scrolled into view (once per opening, not every render). */
let clearingShown: string | null = null;

/** Supplements, activity and water not used today: one compact row to start them (M42). */
function MoreToLog() {
  const items = [
    !supplements.value.length && (
      <button key="s" class="chip" onClick={() => open({ kind: 'supplement' })}>
        + {t('supplements')}
      </button>
    ),
    !dayActivities.value.length && (
      <button key="a" class="chip" onClick={() => open({ kind: 'activity' })}>
        + {t('activityLog')}
      </button>
    ),
    !dayWater.value && (
      <button key="w" class="chip" onClick={() => void addWater(200)}>
        +{fmt(2)} dl {t('water').toLowerCase()}
      </button>
    ),
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <section class="more-log" aria-label={t('moreToLog')}>
      <div class="chips">{items}</div>
    </section>
  );
}

/** Why the target changed, step by step (M41): loaded only when asked for. */
const energyWhy = lazyView(() => import('./EnergyWhy'));

/** The first start (M45): nothing logged ever, no profile yet, not dismissed. */
const welcomeDue = () => !settings.value.welcomed && settings.value.profile.age == null && usage.value.size === 0 && entries.value.length === 0;

/** This week's energy-target change, not yet dismissed. */
function energyNoteDue(now: Date): boolean {
  const c = settings.value.energyChange;
  return !!c && !c.seen && isoWeek(c.date).key === isoWeek(isoDate(now)).key;
}

/** "Ditt energimål ändrades: nu 2 430 kcal/dag (+150). Varför?" */
function EnergyNote({ now }: { now: Date }) {
  const [why, setWhy] = useState(false);
  const c = settings.value.energyChange;
  if (!c || !energyNoteDue(now)) return null;
  const d = c.to - c.from;
  return (
    <section class="card checkin-teaser energy-note" role="status">
      <span>
        {t('followDone').replace('{kcal}', fmt(c.to)).replace('{delta}', `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}`)}{' '}
        <button class="link inline" aria-expanded={why} onClick={() => setWhy(!why)}>
          {t('followWhy')}
        </button>
        {why && <energyWhy.Lazy change={c} />}
      </span>
      <button class="btn icon quiet" aria-label={t('notNow')} title={t('notNow')} onClick={() => void updateSettings({ energyChange: { ...c, seen: true } })}>
        <Icon name="close" size={18} />
      </button>
    </section>
  );
}

function name(ref: string): string {
  const f = foods.value.get(ref);
  return f ? foodName(f, lang.value) : '…';
}

function entryKcal(e: Entry): number {
  const v = entryVector(e, foods.value);
  return v ? (value(v, 'kcal') * e.grams) / 100 : 0;
}

function ActivityCard() {
  return (
    <section class="card tight">
      <header class="meal-head">
        <h2>{t('activityLog')}</h2>
        <span class="num muted">{burnedToday.value ? `−${fmt(burnedToday.value)} kcal` : ''}</span>
        <button class="btn icon" aria-label={`${t('add')}: ${t('activityLog')}`} onClick={() => open({ kind: 'activity' })}>
          <Icon name="plus" size={22} />
        </button>
      </header>
      {dayActivities.value.length > 0 && (
        <ul class="entries">
          {dayActivities.value.map((a) => {
            const types = activityTypes.value;
            // Unknown id (e.g. from a backup made with another release): show the id itself.
            const type = types?.find((x) => x.id === a.type);
            const name = types ? (type ? activityName(type) : a.type) : '…';
            return (
              <li key={a.id} class="ingredient">
                <button class="entry" onClick={() => open({ kind: 'activity', id: a.id })}>
                  <span class="entry-name">{name}</span>
                  <span class="num muted">{fmt(a.minutes)} min</span>
                  <span class="num">{fmt(a.kcal)} kcal</span>
                </button>
                <button class="btn icon quiet" aria-label={`${t('remove')} ${name}`} onClick={async () => {
                    const gone = await removeActivity(a.id);
                    if (gone) showToast(t('toastActivityRemoved').replace('{name}', name), () => restoreActivity(gone));
                  }}
                >
                  <Icon name="close" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function WaterCard() {
  return (
    <section class="card tight">
      <header class="meal-head">
        <h2>{t('water')}</h2>
        <span class="num">{fmt(dayWater.value / 1000, 2)} l</span>
      </header>
      <div class="chips">
        <button class="chip" onClick={() => void addWater(200)}>+{fmt(2)} dl</button>
        <button class="chip" onClick={() => void addWater(500)}>+{fmt(5)} dl</button>
        <button class="chip" disabled={dayWater.value === 0} onClick={() => void addWater(-200)}>
          −{fmt(2)} dl
        </button>
      </div>
    </section>
  );
}

/** Supplements: daily ones as a checklist (one tap logs the daily dose), the rest with "+1". */
function SupplementCard() {
  const byRef = new Map<string, Entry[]>();
  for (const e of entries.value) if (supplementRefs.value.has(e.foodRef)) byRef.set(e.foodRef, [...(byRef.get(e.foodRef) ?? []), e]);
  // This day's checklist: daily ones scheduled for this weekday, as-needed ones, and anything taken.
  const list = supplements.value
    .filter((f) => (f.supplement!.perDay === 0 && inSeason(f.supplement!, date.value)) || scheduledOn(f.supplement!, date.value) || byRef.has(f.ref))
    .sort((a, b) => timeRank(a.supplement!) - timeRank(b.supplement!));
  // Winter ones resting in summer (M51): said once, so the card isn't a mystery when it's empty.
  const resting = supplements.value.filter((f) => !inSeason(f.supplement!, date.value)).length;
  return (
    <section class="card tight">
      <header class="meal-head">
        <h2>{t('supplements')}</h2>
        <span />
        <button class="btn icon" aria-label={`${t('add')}: ${t('supplements')}`} onClick={() => open({ kind: 'supplement' })}>
          <Icon name="plus" size={22} />
        </button>
      </header>
      {list.length === 0 && resting > 0 && <p class="muted small">{t('supplementsResting').replace('{n}', String(resting))}</p>}
      {list.length > 0 && (
        <ul class="entries">
          {list.map((f) => {
            const s = f.supplement!;
            const taken = byRef.get(f.ref) ?? [];
            const qty = taken.reduce((n, e) => n + (e.qty ?? e.grams), 0);
            return (
              <li key={f.ref} class="ingredient">
                {s.perDay > 0 && (
                  <input
                    type="checkbox"
                    class="supp-check"
                    checked={taken.length > 0}
                    aria-label={`${t('supplementTaken')}: ${f.sv}`}
                    onChange={() => void toggleSupplementTaken(f.ref)}
                  />
                )}
                <button class="entry" onClick={() => open({ kind: 'supplement', ref: f.ref })}>
                  <span class="entry-name">
                    {f.sv}
                    {s.time && <span class="muted small"> · {t(`time_${s.time}`)}</span>}
                  </span>
                  {!taken.length && (
                    <span class="num muted">{s.perDay ? `${fmtAmount(s.perDay)} ${unitLabel(s.unit)}/${t('perDayShort')}` : ''}</span>
                  )}
                </button>
                {taken.length > 0 && (
                  <button class="btn small num" onClick={() => open({ kind: 'food', ref: f.ref, entryId: taken[taken.length - 1].id })}>
                    {fmtAmount(qty)} {unitLabel(s.unit, qty)}
                  </button>
                )}
                {s.perDay === 0 && (
                  <button class="btn small" aria-label={`+1 ${unitLabel(s.unit)} ${f.sv}`} onClick={() => void takeSupplement(f.ref, 1)}>
                    +1
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
