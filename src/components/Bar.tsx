import { fmtUnit } from '../lib/i18n';
import { leftText as left } from '../lib/totals';
import type { Target } from '../lib/targets';

interface Props {
  label: string;
  amount: number;
  unit: string;
  target?: Target;
  /** The value isn't known for this food (not analysed / not entered). */
  unknown?: boolean;
  /** The headline figure (energy on the diary): a big number. */
  hero?: boolean;
  /** With `hero`: the day is over. */
  past?: boolean;
}

/** Progress bar of an amount against a target (min) or a limit (max). */
export function Bar({ label, amount, unit, target, unknown, hero, past }: Props) {
  if (unknown) {
    return (
      <div class="bar">
        <div class="bar-head">
          <span>{label}</span>
          <span class="num muted">– {unit}</span>
        </div>
      </div>
    );
  }
  const goal = target?.min ?? target?.max ?? null;
  const pct = goal ? (amount / goal) * 100 : 0;
  const over = target?.max != null && amount > target.max;
  const reached = target?.min != null && amount >= target.min;
  const cls = over ? 'bar over' : reached ? 'bar ok' : 'bar';
  if (hero) {
    // The diary's energy: a big number and the target beside it (the bar and what is left say the %, M78).
    return (
      <div class={`${cls} hero`}>
        <h2 class="visually-hidden">{label}</h2>
        <div class="hero-num num">
          {fmtUnit(amount, unit)}
          <small>
            {goal ? ` / ${fmtUnit(goal, unit)}` : ''} {unit}
          </small>
        </div>
        {goal ? (
          <div class="track">
            <div class="fill" style={{ transform: `scaleX(${Math.min(pct, 100) / 100})` }} />
          </div>
        ) : null}
        {/* What is left of the day (M63), in plain words: no alarm colour when it's passed. */}
        {goal ? <p class="hero-left num">{left(goal - amount, unit, past)}</p> : null}
      </div>
    );
  }
  return (
    <div class={cls}>
      <div class="bar-head">
        <span>{label}</span>
        <span class="num">
          {fmtUnit(amount, unit)}
          {goal ? ` / ${fmtUnit(goal, unit)}` : ''} {unit}
          {goal ? <b> {Math.round(pct)}%</b> : null}
        </span>
      </div>
      {goal ? (
        <div class="track">
          <div class="fill" style={{ transform: `scaleX(${Math.min(pct, 100) / 100})` }} />
        </div>
      ) : null}
    </div>
  );
}
