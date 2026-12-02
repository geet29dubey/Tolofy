/** Font family names registered with expo-font in app/_layout.tsx. */
export const fonts = {
  heading: 'Outfit_600SemiBold',
  headingBold: 'Outfit_700Bold',
  body: 'DMSans_400Regular',
  bodyMedium: 'DMSans_500Medium',
  hindi: 'Hind_500Medium',
  hindiBold: 'Hind_600SemiBold',
} as const;

/** Sizes in sp. Body is never below 16. Large numerals are 28–40. */
export const fontSizes = {
  caption: 16, // same floor as body; used for meta in secondary colour
  body: 16,
  bodyLarge: 18,
  title: 22,
  heading: 26,
  numeral: 32,
  numeralLarge: 40,
} as const;

const DEVANAGARI = /[ऀ-ॿ]/;

export function isDevanagari(text: string): boolean {
  return DEVANAGARI.test(text);
}
