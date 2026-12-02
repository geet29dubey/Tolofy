import { currentEntries, entryTotals, latestVersionMap } from '@/features/ledger/compute';
import type { LedgerEntry, Payment } from '@/features/ledger/types';
import { istDaysBetween, toIstParts } from '@/lib/format';
import { latestVersions } from './reconcile';
import type { ReconException } from './types';

export interface MonthKey {
  year: number;
  month: number; // 0-11
}

export const monthOf = (iso: string): MonthKey => {
  const p = toIstParts(iso);
  return { year: p.year, month: p.month };
};
const sameMonth = (a: MonthKey, b: MonthKey) => a.year === b.year && a.month === b.month;
const shift = (m: MonthKey, by: number): MonthKey => {
  const idx = m.year * 12 + m.month + by;
  return { year: Math.floor(idx / 12), month: ((idx % 12) + 12) % 12 };
};

/** Margin per kg over a set of entries: (sales ₹ ÷ sales kg) − (purchases ₹ ÷ purchases kg), per grade, weighted by kg sold. */
export function netPerKgMargin(entries: readonly LedgerEntry[]): { marginPaisePerKg: number | null; soldKg: number } {
  const byGrade = new Map<string, { buyP: number; buyKg: number; sellP: number; sellKg: number }>();
  for (const e of entries) {
    const g = byGrade.get(e.gradeCode) ?? { buyP: 0, buyKg: 0, sellP: 0, sellKg: 0 };
    const t = entryTotals(e);
    if (e.direction === 'buy') {
      g.buyP += t.netPaise;
      g.buyKg += t.netWeightTenths / 10;
    } else {
      g.sellP += t.netPaise;
      g.sellKg += e.weightTenths / 10;
    }
    byGrade.set(e.gradeCode, g);
  }
  let weighted = 0;
  let soldKg = 0;
  for (const g of byGrade.values()) {
    if (g.buyKg <= 0 || g.sellKg <= 0) continue; // a margin needs both sides for the grade
    weighted += (g.sellP / g.sellKg - g.buyP / g.buyKg) * g.sellKg;
    soldKg += g.sellKg;
  }
  return { marginPaisePerKg: soldKg > 0 ? Math.round(weighted / soldKg) : null, soldKg };
}

export interface MonthlyValueReport {
  month: MonthKey;
  current: { marginPaisePerKg: number | null; soldKg: number };
  baseline: { marginPaisePerKg: number | null; soldKg: number; months: number };
  /** (current − baseline) × kg sold this month. Profit effect of better margins. */
  marginGainPaise: number | null;
  /** Recovered from suppliers/transporters for classified differences that have evidence attached. */
  deductionsRecoveredPaise: number;
  deductionsWithoutEvidence: number;
  /** Payments received this month on sales older than 30 days. Cash-flow, NOT profit. */
  overdueCollectedPaise: number;
}

/**
 * Monthly value report. Each rupee is counted in exactly one line:
 *  - margin gain comes only from ledger rates,
 *  - recovered deductions only from reconciliation exceptions with evidence (not from ledger deductions),
 *  - overdue dues collected are shown as cash-flow and never added to profit.
 */
export function monthlyValueReport(input: {
  month: MonthKey;
  entries: readonly LedgerEntry[]; // all versions
  payments: readonly Payment[];
  exceptions: readonly ReconException[]; // all loads, all versions
  baselineMonths?: number;
}): MonthlyValueReport {
  const months = input.baselineMonths ?? 3;
  const cur = currentEntries(input.entries);
  const inMonth = cur.filter((e) => sameMonth(monthOf(e.occurredAt), input.month));
  const baselineSet = cur.filter((e) => {
    const m = monthOf(e.occurredAt);
    for (let i = 1; i <= months; i++) if (sameMonth(m, shift(input.month, -i))) return true;
    return false;
  });
  const current = netPerKgMargin(inMonth);
  const baseline = netPerKgMargin(baselineSet);
  const marginGainPaise =
    current.marginPaisePerKg !== null && baseline.marginPaisePerKg !== null
      ? Math.round((current.marginPaisePerKg - baseline.marginPaisePerKg) * current.soldKg)
      : null;

  const ex = latestVersions(input.exceptions).filter((x) => sameMonth(monthOf(x.createdAt), input.month));
  const withEvidence = ex.filter((x) => x.evidencePath && x.recoveredPaise > 0);
  const latest = latestVersionMap(input.entries);
  const byId = new Map(cur.map((e) => [e.id, e]));
  const overdueCollectedPaise = input.payments
    .filter((p) => sameMonth(monthOf(p.paidAt), input.month))
    .filter((p) => {
      const e = byId.get(latest.get(p.entryId) ?? p.entryId);
      return !!e && e.direction === 'sell' && istDaysBetween(e.occurredAt, p.paidAt) > 30;
    })
    .reduce((a, p) => a + p.amountPaise, 0);

  return {
    month: input.month,
    current,
    baseline: { ...baseline, months },
    marginGainPaise,
    deductionsRecoveredPaise: withEvidence.reduce((a, x) => a + x.recoveredPaise, 0),
    deductionsWithoutEvidence: ex.filter((x) => x.recoveredPaise > 0 && !x.evidencePath).length,
    overdueCollectedPaise,
  };
}
