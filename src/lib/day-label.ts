import { addDays, isoDate } from './db';
import { locale, t } from './i18n';

/** "Idag", "Igår", "Imorgon", else "tis 3 nov.". */
export function dayLabel(d: string): string {
  const today = isoDate(new Date());
  if (d === today) return t('today');
  if (d === addDays(today, -1)) return t('yesterday');
  if (d === addDays(today, 1)) return t('tomorrow');
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
}
