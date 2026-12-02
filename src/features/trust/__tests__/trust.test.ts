import { regionName } from '../regions';
import { suppressCell } from '../types';

describe('aggregate suppression (mirrors the server)', () => {
  const base = { month: '2026-11-01', region: '41', direction: 'sell' as const, p10Paise: 1400, medianPaise: 1450, p90Paise: 1500 };
  it('shows cells with ≥10 observations from ≥5 businesses', () => {
    expect(suppressCell({ ...base, n: 10, orgs: 5 })).toMatchObject({ suppressed: false, medianPaise: 1450 });
  });
  it.each([[9, 9], [12, 4], [100, 1]])('hides n=%i orgs=%i, without leaking counts or rates', (n, orgs) => {
    expect(suppressCell({ ...base, n, orgs })).toEqual({ month: base.month, region: '41', direction: 'sell', suppressed: true });
  });
});

describe('regionName', () => {
  it('maps pincode prefixes to postal regions', () => {
    expect(regionName('11', 'en')).toBe('Delhi');
    expect(regionName('41', 'en')).toBe('Maharashtra & Goa');
    expect(regionName('560001', 'hi')).toBe('कर्नाटक');
    expect(regionName('99', 'en')).toBe('99xxxx');
  });
});
