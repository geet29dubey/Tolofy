import type { Deduction, LedgerEntry, Payment } from './types';

export interface EntryTotals {
  netWeightTenths: number;
  grossPaise: number; // net weight × rate
  amountDeductionsPaise: number;
  netPaise: number; // what changes hands
  paidPaise: number; // at entry + later payments
  duePaise: number;
}

/** kg (tenths) × ₹/kg (paise) → paise, rounded half away from zero to the nearest paisa. */
export function weightTimesRate(weightTenths: number, ratePaise: number): number {
  return Math.round((weightTenths * ratePaise) / 10);
}

export function sumDeductions(ds: readonly Deduction[], kind: Deduction['kind']): number {
  return ds.filter((d) => d.kind === kind).reduce((a, d) => a + d.value, 0);
}

export function entryTotals(
  e: Pick<LedgerEntry, 'weightTenths' | 'ratePaise' | 'deductions' | 'paidPaise'>,
  laterPayments: readonly Pick<Payment, 'amountPaise'>[] = [],
): EntryTotals {
  const netWeightTenths = Math.max(0, e.weightTenths - sumDeductions(e.deductions, 'weight'));
  const grossPaise = weightTimesRate(netWeightTenths, e.ratePaise);
  const amountDeductionsPaise = sumDeductions(e.deductions, 'amount');
  const netPaise = Math.max(0, grossPaise - amountDeductionsPaise);
  const paidPaise = e.paidPaise + laterPayments.reduce((a, p) => a + p.amountPaise, 0);
  return { netWeightTenths, grossPaise, amountDeductionsPaise, netPaise, paidPaise, duePaise: Math.max(0, netPaise - paidPaise) };
}

/** Entries that count: latest version of each chain, not voided. */
export function currentEntries<T extends Pick<LedgerEntry, 'id' | 'supersedesId' | 'voided'>>(entries: readonly T[]): T[] {
  const superseded = new Set(entries.map((e) => e.supersedesId).filter((x): x is string => !!x));
  return entries.filter((e) => !superseded.has(e.id) && !e.voided);
}

/** Maps every entry id in a correction chain to the id of its latest version. */
export function latestVersionMap(entries: readonly Pick<LedgerEntry, 'id' | 'supersedesId'>[]): Map<string, string> {
  const next = new Map<string, string>();
  for (const e of entries) if (e.supersedesId) next.set(e.supersedesId, e.id);
  const out = new Map<string, string>();
  for (const e of entries) {
    let id = e.id;
    const seen = new Set<string>();
    while (next.has(id) && !seen.has(id)) {
      seen.add(id);
      id = next.get(id)!;
    }
    out.set(e.id, id);
  }
  return out;
}

export const tenthsToKg = (t: number): number => t / 10;
export const kgToTenths = (kg: number): number => Math.round(kg * 10);
export const paiseToRupees = (p: number): number => p / 100;
export const rupeesToPaise = (r: number): number => Math.round(r * 100);
