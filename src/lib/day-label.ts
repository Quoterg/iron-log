import { addDays, isoDate } from './db';
import { locale, t } from './i18n';

/** "Idag", "Igår", "Imorgon", else "tis 3 nov."; with the year when the same date nearer today could be meant. */
export function dayLabel(d: string): string {
  const today = isoDate(new Date());
  if (d === today) return t('today');
  if (d === addDays(today, -1)) return t('yesterday');
  if (d === addDays(today, 1)) return t('tomorrow');
  const far = d < addDays(today, -300) || d > addDays(today, 300);
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', year: far ? 'numeric' : undefined });
}
