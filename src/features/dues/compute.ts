import { istDaysBetween } from '@/lib/format';
import { currentEntries, entryTotals, latestVersionMap } from '@/features/ledger/compute';
import type { LedgerEntry, Payment } from '@/features/ledger/types';

export type AgeBucket = '0_30' | '31_60' | '61_90' | '90_plus';
export const AGE_BUCKETS: AgeBucket[] = ['0_30', '31_60', '61_90', '90_plus'];

export interface Due {
  entry: LedgerEntry;
  side: 'receive' | 'pay'; // we receive on our sales, we pay on our buys
  netPaise: number;
  paidPaise: number;
  duePaise: number;
  ageDays: number;
  bucket: AgeBucket;
  overdue: boolean;
  /** Disputed receipts are kept out of ageing and shown separately. */
  disputed: boolean;
}

export function bucketFor(ageDays: number): AgeBucket {
  if (ageDays <= 30) return '0_30';
  if (ageDays <= 60) return '31_60';
  if (ageDays <= 90) return '61_90';
  return '90_plus';
}

export function computeDues(entries: readonly LedgerEntry[], payments: readonly Payment[], now: Date = new Date()): Due[] {
  // Payments stay attached to the entry they were made against; corrections move them to the latest version.
  const latest = latestVersionMap(entries);
  const byEntry = new Map<string, Payment[]>();
  for (const p of payments) {
    const id = latest.get(p.entryId) ?? p.entryId;
    byEntry.set(id, [...(byEntry.get(id) ?? []), p]);
  }
  return currentEntries(entries)
    .map((entry): Due | null => {
      const t = entryTotals(entry, byEntry.get(entry.id) ?? []);
      if (t.duePaise <= 0) return null;
      const ageDays = Math.max(0, istDaysBetween(entry.occurredAt, now));
      return {
        entry,
        side: entry.direction === 'sell' ? 'receive' : 'pay',
        netPaise: t.netPaise,
        paidPaise: t.paidPaise,
        duePaise: t.duePaise,
        ageDays,
        bucket: bucketFor(ageDays),
        overdue: entry.dueDate ? istDaysBetween(entry.dueDate, now) > 0 : false,
        disputed: entry.receiptStatus === 'disputed',
      };
    })
    .filter((d): d is Due => d !== null)
    .sort((a, b) => b.ageDays - a.ageDays);
}

export function summariseDues(dues: readonly Due[]) {
  const empty = () => ({ '0_30': 0, '31_60': 0, '61_90': 0, '90_plus': 0 }) as Record<AgeBucket, number>;
  const out = { receive: { total: 0, disputed: 0, buckets: empty() }, pay: { total: 0, disputed: 0, buckets: empty() } };
  for (const d of dues) {
    if (d.disputed) {
      out[d.side].disputed += d.duePaise;
      continue;
    }
    out[d.side].total += d.duePaise;
    out[d.side].buckets[d.bucket] += d.duePaise;
  }
  return out;
}
