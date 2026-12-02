import { en } from '@/i18n/en';
import { hi } from '@/i18n/hi';

type Tree = { [k: string]: string | Tree };

function flatten(o: Tree, prefix = ''): Record<string, string> {
  return Object.entries(o).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') acc[key] = v;
    else Object.assign(acc, flatten(v, key));
    return acc;
  }, {});
}

const fe = flatten(en as unknown as Tree);
const fh = flatten(hi as unknown as Tree);

describe('i18n resources', () => {
  it('have the same keys in hi and en', () => expect(Object.keys(fh).sort()).toEqual(Object.keys(fe).sort()));
  it('have no empty strings', () => {
    expect(Object.entries(fe).filter(([, v]) => !v.trim())).toEqual([]);
    expect(Object.entries(fh).filter(([, v]) => !v.trim())).toEqual([]);
  });
  it('keep the same interpolation variables', () => {
    const vars = (s: string) => (s.match(/{{\w+}}/g) ?? []).sort();
    for (const k of Object.keys(fe)) expect([k, vars(fh[k] ?? '')]).toEqual([k, vars(fe[k] ?? '')]);
  });
  it('use the taglines exactly', () => {
    expect(en.common.tagline).toBe('Value in everything.');
    expect(en.common.taglineSecondary).toBe('Turning waste into worth.');
  });
  it('avoid banned words', () => {
    const banned = /vendor|guaranteed best price|save the planet|\bEPR\b/i;
    expect(Object.values(fe).filter((v) => banned.test(v))).toEqual([]);
  });
});
