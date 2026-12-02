import { colors } from '@/theme/colors';
import { darkPalette, lightPalette, type Palette } from '@/theme/palette';

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const textPairs = (p: Palette): [string, string, string][] => [
  ['text/background', p.text, p.background],
  ['text/surface', p.text, p.surface],
  ['secondary/background', p.textSecondary, p.background],
  ['secondary/surface', p.textSecondary, p.surface],
  ['value/background', p.value, p.background],
  ['value/surface', p.value, p.surface],
  ['onPrimary/primary', p.onPrimary, p.primary],
  ['onHeader/header', p.onHeader, p.header],
  ['onPending/pending', p.onPending, p.pending],
  ['onError/error', p.onError, p.error],
  ['errorText/background', p.errorText, p.background],
  ['errorText/surface', p.errorText, p.surface],
];

describe('WCAG AA contrast (4.5:1 for text)', () => {
  it.each(textPairs(lightPalette))('light %s', (_n, fg, bg) => expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5));
  it.each(textPairs(darkPalette))('dark %s', (_n, fg, bg) => expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5));
  it('never uses sprout or pure black for text', () => {
    for (const p of [lightPalette, darkPalette]) {
      for (const c of [p.text, p.textSecondary, p.value, p.onPrimary]) {
        expect(c).not.toBe(colors.sprout);
        expect(c.toLowerCase()).not.toBe('#000000');
      }
    }
  });
});
