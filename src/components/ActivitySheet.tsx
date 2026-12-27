import { useEffect, useState } from 'preact/hooks';
import { burnedKcal, DEFAULT_WEIGHT_KG, type Activity } from '../lib/activity';
import { ACTIVITIES } from '../lib/activity-types';
import { recentActivities } from '../lib/db-later';
import { activityName, fmt, parseNum, t } from '../lib/i18n';
import { changedKcal, recentKinds } from '../lib/recent-activities';
import { back } from '../nav';
import { dayActivities, settings } from '../state';
import { addActivity, updateActivity } from '../state-later';
import { Sheet } from './Sheet';

const QUICK_MIN = [15, 30, 45, 60];

const byId = (id: string) => ACTIVITIES.find((x) => x.id === id);

/** Log exercise for the selected day, or change what was logged (`id`, M60). Loaded lazily. */
export default function ActivitySheet(props: { id?: string }) {
  const [was] = useState(() => dayActivities.value.find((x) => x.id === props.id));
  const [type, setType] = useState(was?.type ?? ACTIVITIES[0].id);
  const [minutesText, setMinutesText] = useState(String(was?.minutes ?? 30));
  const [recent, setRecent] = useState<Activity[]>([]);
  useEffect(() => {
    if (!was) void recentActivities().then((list) => setRecent(recentKinds(list, (id) => !!byId(id))));
  }, []);
  const [busy, setBusy] = useState(false);
  const a = byId(type); // none: logged with a kind this release doesn't have
  // Whole minutes are stored; validate and preview exactly that (0.4 min would store 0).
  const minutes = Math.round(parseNum(minutesText));
  const valid = minutes >= 1 && minutes <= 1440;
  const weight = settings.value.profile.weightKg;
  const kcal = !valid ? 0 : was ? changedKcal(was, type, a?.met, minutes, weight) : burnedKcal(a!.met, weight ?? DEFAULT_WEIGHT_KG, minutes);

  return (
    <Sheet title={was ? t('editActivity') : t('addActivity')}>
      <form
        class="pad form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || busy) return;
          setBusy(true);
          if (was) await updateActivity({ ...was, type, minutes, kcal });
          else await addActivity(type, a!.met, minutes);
          back();
        }}
      >
        {recent.length > 0 && (
          <div role="group" aria-label={t('recentActivities')}>
            <div class="chips">
            {recent.map((r) => (
              <button
                type="button"
                key={r.id}
                class={type === r.type && minutes === r.minutes ? 'chip on' : 'chip'}
                aria-pressed={type === r.type && minutes === r.minutes}
                onClick={() => {
                  setType(r.type);
                  setMinutesText(String(r.minutes));
                }}
              >
                {activityName(byId(r.type)!)} · {fmt(r.minutes)} min
              </button>
            ))}
            </div>
          </div>
        )}
        <label>
          {t('activityType')}
          <select aria-label={t('activityType')} value={type} onChange={(e) => setType((e.currentTarget as HTMLSelectElement).value)}>
            {!a && <option value={type}>{type}</option>}
            {ACTIVITIES.map((x) => (
              <option key={x.id} value={x.id}>
                {activityName(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('minutes')}
          <input
            type="text"
            inputMode="numeric"
            value={minutesText}
            aria-invalid={!valid}
            onInput={(e) => setMinutesText((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <div class="chips even">
          {QUICK_MIN.map((m) => (
            <button type="button" key={m} class="chip" onClick={() => setMinutesText(String(m))}>
              {m} min
            </button>
          ))}
        </div>
        <p class="num preview">≈ {fmt(kcal)} kcal</p>
        <p class="muted small">{weight ? t('activityNote') : t('activityNoWeight').replace('{kg}', String(DEFAULT_WEIGHT_KG))}</p>
        <div class="actions">
          <button type="submit" class="btn primary" disabled={!valid || busy}>
            {was ? t('save') : t('add')}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
