import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { lastDays, movingAverage, series, type BodyEntry, type BodyMetric } from '../lib/body';
import { isoDate } from '../lib/db';
import { inputNum, locale, parseNum, t } from '../lib/i18n';
import { showToast } from '../state';
import { bodyLog, loadBody, saveBody } from '../state-later';
import { LineChart } from './LineChart';

const METRICS: { key: BodyMetric; label: 'bodyWeight' | 'bodyFat' | 'bodyWaist'; unit: string; min: number; max: number }[] = [
  { key: 'weightKg', label: 'bodyWeight', unit: 'kg', min: 20, max: 400 },
  { key: 'bodyFatPct', label: 'bodyFat', unit: '%', min: 2, max: 75 },
  { key: 'waistCm', label: 'bodyWaist', unit: 'cm', min: 30, max: 250 },
];
const RANGES: { days: number | null; label: 'range30' | 'range90' | 'range365' | 'rangeAll' }[] = [
  { days: 30, label: 'range30' },
  { days: 90, label: 'range90' },
  { days: 365, label: 'range365' },
  { days: null, label: 'rangeAll' },
];

/** The "Kropp" tab: log weight, body fat and waist; see trends. Loaded lazily. */
export default function BodyView() {
  useEffect(() => void loadBody(), []);
  // "Today" moves on if the app stays open past midnight.
  const [today, setToday] = useState(() => isoDate(new Date()));
  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && setToday(isoDate(new Date()));
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
  const [day, setDay] = useState(today);
  const [more, setMore] = useState(false);
  const [range, setRange] = useState<number | null>(90);
  const log = bodyLog.value;
  // Series and trends depend only on the log; range chips just re-slice them.
  const all = useMemo(
    () => METRICS.map((m) => ({ m, all: log ? series(log, m.key) : [] })).map((x) => ({ ...x, trend: movingAverage(x.all) })),
    [log],
  );
  if (!log) return <p class="muted center">{t('loading')}</p>;

  const existing = log.find((e) => e.date === day);
  // Weight first (M76): the date and the other measures on request, or when they are what is being edited.
  const open = more || day !== today || existing?.bodyFatPct != null || existing?.waistCm != null;
  const last = all[0].all[all[0].all.length - 1];
  return (
    <>
      <section class="card form" id="body-form">
        <h2 class="visually-hidden">{t('logBody')}</h2>
        <BodyForm day={day} existing={existing} onDay={setDay} today={today} last={last?.value} more={open} onMore={() => setMore(true)} />
      </section>

      <div class="chips" role="group" aria-label={t('range')}>
        {RANGES.map((r) => (
          <button key={r.label} class={range === r.days ? 'chip on' : 'chip'} aria-pressed={range === r.days} onClick={() => setRange(r.days)}>
            {t(r.label)}
          </button>
        ))}
      </div>
      {all.map(({ m, all, trend }) => {
        // Trend from the full history, so the window's first points still average real data.
        const pts = lastDays(all, today, range);
        const tr = trend.slice(trend.length - pts.length);
        return pts.length ? (
          <section class="card" key={m.key}>
            <LineChart
              title={t(m.label)}
              unit={m.unit}
              points={pts}
              trend={tr}
              weekly={m.key === 'weightKg'}
              onPick={(d) => {
                setDay(d);
                const form = document.getElementById('body-form');
                form?.scrollIntoView({ block: 'start' });
                // Move focus too, so keyboard and screen-reader users land in the form.
                setTimeout(() => form?.querySelector<HTMLInputElement>('input[inputmode]')?.focus(), 0);
              }}
            />
          </section>
        ) : null;
      })}
      {log.length === 0 && <p class="muted center">{t('noBodyData')}</p>}
    </>
  );
}

interface FormProps {
  day: string;
  existing?: BodyEntry;
  onDay: (d: string) => void;
  today: string;
  /** The latest weight, as a hint in the empty field. */
  last?: number;
  /** Show the date, body fat and waist too. */
  more: boolean;
  onMore: () => void;
}

/** A day's measurements as text for the fields. */
const stored = (e?: BodyEntry): Record<BodyMetric, string> => ({
  weightKg: e?.weightKg != null ? inputNum(e.weightKg) : '',
  bodyFatPct: e?.bodyFatPct != null ? inputNum(e.bodyFatPct) : '',
  waistCm: e?.waistCm != null ? inputNum(e.waistCm) : '',
});

function BodyForm({ day, existing, onDay, today, last, more, onMore }: FormProps) {
  const [vals, setVals] = useState(() => stored(existing));
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  /** Typed and not saved: kept when another day is chosen after typing ("I forgot yesterday"). */
  const typed = useRef(new Set<BodyMetric>());
  const form = useRef<HTMLFormElement>(null);
  const shown = useRef(day);
  useLayoutEffect(() => {
    if (shown.current === day) return;
    shown.current = day;
    const next = stored(existing);
    for (const m of METRICS) {
      if (next[m.key]) typed.current.delete(m.key); // the day has its own value
      else if (typed.current.has(m.key)) next[m.key] = vals[m.key];
    }
    setVals(next);
    setError(false);
    setSaved(false);
  }, [day]);

  const submit = async (e: Event) => {
    e.preventDefault();
    if (day > today) return setError(true);
    // Nothing typed: the hint in the field is an earlier weight, not today's.
    if (!existing && METRICS.every((m) => !vals[m.key].trim())) {
      form.current?.querySelector<HTMLInputElement>('.weigh input')?.focus();
      return setError(true);
    }
    const entry: BodyEntry = { date: day, updatedAt: Date.now() };
    for (const m of METRICS) {
      const text = vals[m.key].trim();
      if (!text) continue;
      const v = parseNum(text);
      if (!(v >= m.min && v <= m.max)) return setError(true);
      entry[m.key] = Math.round(v * 10) / 10;
    }
    setError(false);
    await saveBody(entry);
    typed.current.clear();
    setSaved(true);
  };

  /** Delete the day (a tombstone save); Ångra puts the same measurements back. */
  const remove = async () => {
    if (!existing) return;
    await saveBody({ date: day, updatedAt: Date.now() });
    // The form stays when another day is chosen: only the day it shows may be filled in or cleared.
    const here = () => shown.current === day;
    if (here()) {
      setVals(stored());
      typed.current.clear();
    }
    setSaved(false);
    showToast(t('bodyDeleted').replace('{date}', new Date(day + 'T12:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })),
      async () => {
        await saveBody({ ...existing, updatedAt: Date.now() });
        if (here()) setVals(stored(existing));
      },
    );
  };

  const field = (m: (typeof METRICS)[number], hint?: number) => (
    <label key={m.key}>
      {t(m.label)} ({m.unit})
      <input
        type="text"
        inputMode="decimal"
        value={vals[m.key]}
        placeholder={hint != null ? inputNum(hint) : undefined}
        onInput={(e) => {
          setSaved(false);
          typed.current.add(m.key);
          setVals({ ...vals, [m.key]: (e.currentTarget as HTMLInputElement).value });
        }}
      />
    </label>
  );

  return (
    <form ref={form} onSubmit={submit} noValidate>
      {more && (
        <>
          <label>
            {t('date')}
            <input type="date" value={day} max={today} onChange={(e) => onDay((e.currentTarget as HTMLInputElement).value || today)} />
          </label>
          <div class="grid2">{METRICS.slice(1).map((m) => field(m))}</div>
        </>
      )}
      <div class="weigh">
        {field(METRICS[0], last)}
        <button type="submit" class="btn primary">
          {t('save')}
        </button>
      </div>
      {error && <p class="error-text">{t('bodyInvalid')}</p>}
      <div class="links">
        {!more && (
          <button type="button" class="link" onClick={onMore}>
            {t('bodyMore')}
          </button>
        )}
        {existing && (
          <button type="button" class="link danger" onClick={remove}>
            {t('bodyDelete')}
          </button>
        )}
      </div>
      {saved && (
        <p class="small muted" role="status">
          {t('bodySaved')}
        </p>
      )}
    </form>
  );
}
