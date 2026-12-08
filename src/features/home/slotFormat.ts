import type { TFunction } from 'i18next';
import { formatDate, istDaysBetween, toIstParts } from '@/lib/format';

const hm = (iso: string) => {
  const p = toIstParts(iso);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
};

/** "10:00–12:00" in IST. */
export const windowText = (start: string | null, end: string | null): string => (start && end ? `${hm(start)}–${hm(end)}` : '');

/** "Today", "Tomorrow" or "14 Dec" (IST calendar day). */
export function dayText(t: TFunction, iso: string, lang: 'en' | 'hi', now: Date = new Date()): string {
  const d = istDaysBetween(now, iso);
  if (d === 0) return t('household.today');
  if (d === 1) return t('household.tomorrow');
  return formatDate(iso, lang).slice(0, -5);
}
