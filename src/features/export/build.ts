import { entryTotals, latestVersionMap, sumDeductions } from '@/features/ledger/compute';
import type { Customer, LedgerEntry, Payment, Storefront } from '@/features/ledger/types';
import { formatDate, formatINR, formatKg, toIstParts } from '@/lib/format';

export type Period = 'all' | 'this_month' | 'last_30';

export function inPeriod(iso: string, period: Period, now: Date = new Date()): boolean {
  if (period === 'all') return true;
  if (period === 'last_30') return now.getTime() - new Date(iso).getTime() <= 30 * 86_400_000;
  const a = toIstParts(iso);
  const b = toIstParts(now);
  return a.year === b.year && a.month === b.month;
}

/** Quotes a CSV cell and defuses spreadsheet formulas in text (CSV injection). */
export function csvCell(v: string | number | boolean | null | undefined, text = true): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

const num = (n: number) => csvCell(n, false);
const pad2 = (n: number) => String(n).padStart(2, '0');

export const LEDGER_CSV_HEADER = [
  'date', 'time_ist', 'type', 'counterparty', 'material_code', 'weight_kg', 'weight_deductions_kg', 'rate_rs_per_kg',
  'gross_rs', 'amount_deductions_rs', 'deduction_reasons', 'net_rs', 'paid_rs', 'balance_rs', 'payment_mode', 'payment_ref',
  'channel', 'version', 'status', 'receipt', 'sample', 'sync', 'entry_id',
];

/**
 * One row per entry version. Superseded versions are kept and marked, so the export
 * is a full history; totals should use rows with status = current.
 */
export function ledgerCsv(all: readonly LedgerEntry[], payments: readonly Payment[], period: Period = 'all', now = new Date()): string {
  const latest = latestVersionMap(all);
  const paidLater = new Map<string, number>();
  for (const p of payments) {
    const id = latest.get(p.entryId) ?? p.entryId;
    paidLater.set(id, (paidLater.get(id) ?? 0) + p.amountPaise);
  }
  const rows = [...all]
    .filter((e) => inPeriod(e.occurredAt, period, now))
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.version - b.version)
    .map((e) => {
      const current = latest.get(e.id) === e.id && !e.voided;
      const t = entryTotals(e, current ? [{ amountPaise: paidLater.get(e.id) ?? 0 }] : []);
      const ist = toIstParts(e.occurredAt);
      return [
        csvCell(formatDate(e.occurredAt)), csvCell(`${pad2(ist.hour)}:${pad2(ist.minute)}`), csvCell(e.direction), csvCell(e.counterpartyName),
        csvCell(e.gradeCode), num(e.weightTenths / 10), num(sumDeductions(e.deductions, 'weight') / 10), num(e.ratePaise / 100),
        num(t.grossPaise / 100), num(t.amountDeductionsPaise / 100), csvCell(e.deductions.map((d) => d.reason).join('|')),
        num(t.netPaise / 100), num(t.paidPaise / 100), num(current ? t.duePaise / 100 : 0), csvCell(e.paymentMode), csvCell(e.paymentRef),
        csvCell(e.channel), num(e.version), csvCell(current ? 'current' : 'superseded'), csvCell(e.receiptStatus), csvCell(e.sample ? 'sample' : ''),
        csvCell(e.syncState), csvCell(e.id),
      ].join(',');
    });
  // BOM so Excel opens Hindi names correctly.
  return `﻿${LEDGER_CSV_HEADER.join(',')}\r\n${rows.join('\r\n')}${rows.length ? '\r\n' : ''}`;
}

export function ledgerSummary(all: readonly LedgerEntry[], period: Period, now = new Date()) {
  const latest = latestVersionMap(all);
  const cur = all.filter((e) => latest.get(e.id) === e.id && !e.voided && inPeriod(e.occurredAt, period, now));
  const sum = (dir: 'buy' | 'sell') => {
    const list = cur.filter((e) => e.direction === dir);
    return { count: list.length, tenths: list.reduce((a, e) => a + e.weightTenths, 0), paise: list.reduce((a, e) => a + entryTotals(e).netPaise, 0) };
  };
  return { entries: cur, buy: sum('buy'), sell: sum('sell') };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** Printable ledger for the period (current versions only). Labels come from the caller in the user's language. */
export function ledgerHtml(
  all: readonly LedgerEntry[],
  period: Period,
  labels: { title: string; business: string; buy: string; sell: string; sample: string; cols: string[]; generated: string },
  gradeName: (code: string) => string,
  now = new Date(),
): string {
  const s = ledgerSummary(all, period, now);
  const rows = s.entries
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((e) => {
      const t = entryTotals(e);
      return `<tr><td>${esc(formatDate(e.occurredAt))}</td><td>${esc(e.direction === 'buy' ? labels.buy : labels.sell)}</td>
        <td>${esc(e.counterpartyName)}</td><td>${esc(gradeName(e.gradeCode))}${e.sample ? ` ${esc(labels.sample)}` : ''}</td>
        <td class="n">${esc(formatKg(e.weightTenths / 10))}</td><td class="n">${esc(formatINR(e.ratePaise / 100))}</td>
        <td class="n">${esc(formatINR(t.netPaise / 100))}</td></tr>`;
    })
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:sans-serif;color:#1E2B27;padding:16px} h1{color:#0E5A47;margin:0} .muted{color:#4A5753}
    table{width:100%;border-collapse:collapse;font-size:12px;margin-top:12px} th,td{border-bottom:1px solid #F1E6D3;padding:6px 4px;text-align:left}
    th{background:#F1E6D3} td.n{text-align:right} .tot{font-weight:bold;color:#9A4A1E}
  </style></head><body>
    <h1>tolofy</h1><h2>${esc(labels.title)} · ${esc(labels.business)}</h2>
    <p class="tot">${esc(labels.buy)}: ${s.buy.count} · ${esc(formatKg(s.buy.tenths / 10))} · ${esc(formatINR(s.buy.paise / 100))}<br>
    ${esc(labels.sell)}: ${s.sell.count} · ${esc(formatKg(s.sell.tenths / 10))} · ${esc(formatINR(s.sell.paise / 100))}</p>
    <table><thead><tr>${labels.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <p class="muted">${esc(labels.generated)} ${esc(formatDate(now))}</p></body></html>`;
}

/** Everything this phone holds for the business, for data portability. */
export function dataExportJson(data: {
  profile: unknown;
  consents: unknown;
  customers: Customer[];
  entries: LedgerEntry[];
  payments: Payment[];
  storefront: Storefront | null;
}, now = new Date()): string {
  return JSON.stringify({ format: 'tolofy-export', version: 1, exported_at: now.toISOString(), ...data }, null, 2);
}
