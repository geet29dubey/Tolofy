import { csvCell, ledgerCsv, ledgerHtml, LEDGER_CSV_HEADER } from '../build';
import type { LedgerEntry, Payment } from '@/features/ledger/types';

const base: LedgerEntry = {
  id: 'e1', orgId: null, direction: 'buy', customerId: null, counterpartyName: 'Ramesh', counterpartyPhone: null, gradeCode: 'mixed_paper',
  weightTenths: 385, ratePaise: 1200, deductions: [{ kind: 'amount', reason: 'freight', value: 3800 }], paymentMode: 'credit', paidPaise: 0,
  paymentRef: null, channel: 'walk_in', occurredAt: '2026-12-02T06:00:00Z', dueDate: null, notes: null, version: 1, supersedesId: null,
  voided: false, receiptToken: 't', receiptStatus: 'private', sample: false, syncState: 'synced', createdAt: '2026-12-02T06:00:00Z',
};

const parse = (csv: string) => csv.replace(/^﻿/, '').trim().split('\r\n').map((l) => l.split(','));

describe('csvCell', () => {
  it('defuses formulas and quotes separators', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+91 98')).toBe("'+91 98");
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell(-38, false)).toBe('-38');
  });
});

describe('ledgerCsv', () => {
  it('writes a BOM, the header, and the reference receipt row', () => {
    const csv = ledgerCsv([base], []);
    expect(csv.startsWith('﻿')).toBe(true);
    const [header, row] = parse(csv);
    expect(header).toEqual(LEDGER_CSV_HEADER);
    const r = Object.fromEntries(header!.map((h, i) => [h, row![i]]));
    expect(r).toMatchObject({ date: '02 Dec 2026', time_ist: '11:30', weight_kg: '38.5', rate_rs_per_kg: '12', gross_rs: '462', amount_deductions_rs: '38', net_rs: '424', balance_rs: '424', status: 'current' });
  });

  it('keeps corrected versions, marks them, and counts payments once on the current version', () => {
    const v2: LedgerEntry = { ...base, id: 'e2', version: 2, supersedesId: 'e1', weightTenths: 380 };
    const pay: Payment = { id: 'p', entryId: 'e1', amountPaise: 20000, mode: 'upi', ref: null, paidAt: base.occurredAt, syncState: 'synced' };
    const rows = parse(ledgerCsv([v2, base], [pay])).slice(1);
    const col = (name: string) => LEDGER_CSV_HEADER.indexOf(name);
    expect(rows.map((r) => [r[col('version')], r[col('status')], r[col('paid_rs')], r[col('balance_rs')]])).toEqual([
      ['1', 'superseded', '0', '0'],
      ['2', 'current', '200', '218'],
    ]);
  });

  it('filters by period', () => {
    const old = { ...base, id: 'old', occurredAt: '2026-10-01T06:00:00Z' };
    expect(parse(ledgerCsv([base, old], [], 'this_month', new Date('2026-12-15T00:00:00Z')))).toHaveLength(2);
    expect(parse(ledgerCsv([base, old], [], 'all'))).toHaveLength(3);
  });
});

describe('ledgerHtml', () => {
  it('escapes names and shows totals', () => {
    const html = ledgerHtml([{ ...base, counterpartyName: '<script>x</script>' }], 'all',
      { title: 'Hisaab', business: 'A&B', buy: 'Buy', sell: 'Sell', sample: '(sample)', cols: ['Date'], generated: 'Made' }, (c) => c);
    expect(html).not.toContain('<script>x');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A&amp;B');
    expect(html).toContain('₹424');
  });
});
