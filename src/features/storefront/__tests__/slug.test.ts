import { makeSlug, SLUG_RE } from '../slug';

describe('makeSlug', () => {
  const fixed = () => 0;
  it('makes a readable, valid slug', () => {
    expect(makeSlug('Gupta Kabadi & Sons', fixed)).toBe('gupta-kabadi-sons-aaaa');
    expect(SLUG_RE.test(makeSlug('Gupta Kabadi'))).toBe(true);
  });
  it('falls back for Hindi-only or very short names', () => {
    expect(makeSlug('गुप्ता कबाड़ी', fixed)).toBe('tolofy-aaaa');
    expect(SLUG_RE.test(makeSlug('A'))).toBe(true);
  });
  it('is random enough not to collide in practice', () => {
    const set = new Set(Array.from({ length: 500 }, () => makeSlug('Same Name')));
    expect(set.size).toBeGreaterThan(490);
  });
});
