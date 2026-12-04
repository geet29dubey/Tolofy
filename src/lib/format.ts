/**
 * Indian formatting helpers. Implemented by hand rather than with Intl so the
 * output is identical on low-end Android devices whose Hermes Intl data varies.
 */

/** Groups an integer string the Indian way: 147000 -> 1,47,000. */
function groupIndian(intPart: string): string {
  if (intPart.length <= 3) return intPart;
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

export function formatIndianNumber(value: number, fractionDigits = 0): string {
  if (!Number.isFinite(value)) return '—';
  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(fractionDigits);
  const [intPart = '0', frac] = fixed.split('.');
  const body = frac ? `${groupIndian(intPart)}.${frac}` : groupIndian(intPart);
  return negative ? `−${body}` : body;
}

/** ₹1,47,000 — whole rupees unless paise are present. */
export function formatINR(value: number, opts: { paise?: boolean } = {}): string {
  const showPaise = opts.paise ?? !Number.isInteger(Math.round(value * 100) / 100);
  const digits = showPaise ? 2 : 0;
  const n = formatIndianNumber(value, digits);
  return n.startsWith('−') ? `−₹${n.slice(1)}` : `₹${n}`;
}

/** Rate per kg: ₹12 / kg */
export function formatRate(rupeesPerKg: number): string {
  return `${formatINR(rupeesPerKg)} / kg`;
}

/** 38.5 kg — always one decimal place. */
export function formatKg(kg: number): string {
  return `${formatIndianNumber(kg, 1)} kg`;
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// i18n-review: Hindi month names
const MONTHS_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Returns the calendar parts of a moment as seen in IST (UTC+05:30, no DST). */
export function toIstParts(date: Date | string | number) {
  const d = new Date(new Date(date).getTime() + IST_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

/** 02 Dec 2026 (IST). */
export function formatDate(date: Date | string | number, lang: 'en' | 'hi' = 'en'): string {
  const p = toIstParts(date);
  const months = lang === 'hi' ? MONTHS_HI : MONTHS_EN;
  return `${String(p.day).padStart(2, '0')} ${months[p.month]} ${p.year}`;
}

/** 02 Dec 2026, 14:05 IST */
export function formatDateTime(date: Date | string | number, lang: 'en' | 'hi' = 'en'): string {
  const p = toIstParts(date);
  return `${formatDate(date, lang)}, ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')} IST`;
}

/** Days between two instants, by IST calendar date. Used for dues ageing. */
export function istDaysBetween(from: Date | string | number, to: Date | string | number): number {
  const a = toIstParts(from);
  const b = toIstParts(to);
  const da = Date.UTC(a.year, a.month, a.day);
  const db = Date.UTC(b.year, b.month, b.day);
  return Math.round((db - da) / 86_400_000);
}

/** Normalises an Indian mobile number to E.164 (+91XXXXXXXXXX) or returns null. */
export function normaliseIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(local)) return null;
  return `+91${local}`;
}

/** Shows a stored Indian mobile number as +91 98100 00001 (accepts 91…, +91… or 10 digits). */
export function formatIndianPhone(phone: string): string {
  const local = phone.replace(/\D/g, '').slice(-10);
  return local.length === 10 ? `+91 ${local.slice(0, 5)} ${local.slice(5)}` : phone;
}

/** Weights above a tonne read better in tonnes: 8,200 kg → "8.2 t". */
export function formatTonnesOrKg(kg: number): string {
  return kg >= 1000 ? `${formatIndianNumber(kg / 1000, 1)} t` : formatKg(kg);
}
