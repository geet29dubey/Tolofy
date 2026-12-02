import { toIstParts } from '@/lib/format';
import { currentEntries, entryTotals } from './compute';
import type { LedgerEntry } from './types';

const sameIstDay = (a: string | Date, b: Date) => {
  const x = toIstParts(a);
  const y = toIstParts(b);
  return x.year === y.year && x.month === y.month && x.day === y.day;
};

export function todaySummary(entries: readonly LedgerEntry[], now: Date = new Date()) {
  const out = { buy: { tenths: 0, paise: 0, count: 0 }, sell: { tenths: 0, paise: 0, count: 0 } };
  for (const e of currentEntries(entries)) {
    if (!sameIstDay(e.occurredAt, now)) continue;
    const t = entryTotals(e);
    out[e.direction].tenths += e.weightTenths;
    out[e.direction].paise += t.netPaise;
    out[e.direction].count += 1;
  }
  return out;
}
