import { formatDate, formatDateTime, formatINR, formatKg, formatRate, istDaysBetween, normaliseIndianMobile } from '@/lib/format';

describe('Indian number formatting', () => {
  it.each([
    [0, '₹0'],
    [462, '₹462'],
    [1000, '₹1,000'],
    [147000, '₹1,47,000'],
    [12345678, '₹1,23,45,678'],
    [-38, '−₹38'],
    [12.5, '₹12.50'],
  ])('formatINR(%p) = %p', (v, out) => expect(formatINR(v)).toBe(out));

  it('formats kg with one decimal', () => {
    expect(formatKg(38.5)).toBe('38.5 kg');
    expect(formatKg(10000)).toBe('10,000.0 kg');
    expect(formatKg(9649.96)).toBe('9,650.0 kg');
  });

  it('formats rate per kg', () => expect(formatRate(12)).toBe('₹12 / kg'));
});

describe('dates in IST', () => {
  it('uses DD MMM YYYY', () => expect(formatDate('2026-12-02T06:00:00Z')).toBe('02 Dec 2026'));
  it('rolls over at IST midnight, not UTC', () => {
    // 19:00 UTC on 1 Dec is 00:30 IST on 2 Dec
    expect(formatDate('2026-12-01T19:00:00Z')).toBe('02 Dec 2026');
    expect(formatDateTime('2026-12-01T19:00:00Z')).toBe('02 Dec 2026, 00:30 IST');
  });
  it('has Hindi month names', () => expect(formatDate('2026-12-02T06:00:00Z', 'hi')).toBe('02 दिसंबर 2026'));
  it('counts ageing days by IST calendar date', () => {
    expect(istDaysBetween('2026-11-01T20:00:00Z', '2026-12-01T06:00:00Z')).toBe(29);
  });
});

describe('phone numbers', () => {
  it.each([
    ['98765 43210', '+919876543210'],
    ['+91 98765-43210', '+919876543210'],
    ['919876543210', '+919876543210'],
  ])('accepts %p', (i, o) => expect(normaliseIndianMobile(i)).toBe(o));
  it.each(['12345', '5876543210', '98765432101'])('rejects %p', (i) => expect(normaliseIndianMobile(i)).toBeNull());
});
