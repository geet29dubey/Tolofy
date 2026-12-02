import { currentEntries, entryTotals } from '@/features/ledger/compute';
import type { LedgerEntry } from '@/features/ledger/types';

export interface StockLine {
  gradeCode: string;
  boughtTenths: number;
  soldTenths: number;
  onHandTenths: number; // may go negative if sales were logged before purchases
  lastMovementAt: string | null;
}

/** Stock = purchases (net of weight deductions) − sales, per grade, from current entry versions. */
export function stockByGrade(entries: readonly LedgerEntry[]): StockLine[] {
  const map = new Map<string, StockLine>();
  for (const e of currentEntries(entries)) {
    const line = map.get(e.gradeCode) ?? { gradeCode: e.gradeCode, boughtTenths: 0, soldTenths: 0, onHandTenths: 0, lastMovementAt: null };
    // Buys add what we kept after deductions; sales remove the full weight that left the yard.
    if (e.direction === 'buy') line.boughtTenths += entryTotals(e).netWeightTenths;
    else line.soldTenths += e.weightTenths;
    line.onHandTenths = line.boughtTenths - line.soldTenths;
    if (!line.lastMovementAt || e.occurredAt > line.lastMovementAt) line.lastMovementAt = e.occurredAt;
    map.set(e.gradeCode, line);
  }
  return [...map.values()].sort((a, b) => b.onHandTenths - a.onHandTenths);
}
