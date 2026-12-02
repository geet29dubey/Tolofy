import { colors } from './colors';

/**
 * Semantic roles mapped onto brand tokens for light and dark mode.
 * Components read from a Palette, never from raw hex values.
 */
export interface Palette {
  mode: 'light' | 'dark';
  background: string;
  surface: string; // cards
  surfaceAlt: string; // inset panels
  text: string;
  textSecondary: string;
  primary: string; // button fill, active tab
  onPrimary: string; // text on primary
  border: string;
  value: string; // money and weight figures
  header: string;
  onHeader: string;
  pending: string;
  onPending: string;
  error: string; // fills (chips, danger buttons)
  onError: string;
  errorText: string; // error messages, always with an icon
  success: string;
  illustration: string; // sprout, never text
  accent: string; // copper accent for borders, icons, rules — not small text
}

export const lightPalette: Palette = {
  mode: 'light',
  background: colors.cream,
  surface: colors.ret,
  surfaceAlt: colors.cream,
  text: colors.koyla,
  textSecondary: colors.graphite,
  primary: colors.hara,
  onPrimary: colors.cream,
  border: colors.graphite,
  value: colors.taambaDeep,
  header: colors.hara,
  onHeader: colors.cream,
  pending: colors.amber,
  onPending: colors.koyla,
  error: colors.brick,
  onError: colors.cream,
  errorText: colors.brick,
  success: colors.hara,
  illustration: colors.sprout,
  accent: colors.taambaDeep,
};

export const darkPalette: Palette = {
  mode: 'dark',
  background: colors.raat,
  surface: colors.hara,
  surfaceAlt: colors.raat,
  text: colors.cream,
  textSecondary: colors.ret,
  // On dark grounds the primary button flips to cream so it stays visible on raat.
  primary: colors.cream,
  onPrimary: colors.raat,
  border: colors.ret,
  // taamba on raat is 2.98:1 and on hara 2.0:1, below WCAG AA even for large text,
  // so in dark mode copper is a non-text accent (see `accent`) and figures use ret (9.9:1).
  value: colors.ret,
  header: colors.raat,
  onHeader: colors.cream,
  pending: colors.amber,
  onPending: colors.koyla,
  error: colors.brick,
  onError: colors.cream,
  errorText: colors.cream, // brick on raat is 2.05:1
  success: colors.cream,
  illustration: colors.sprout,
  accent: colors.taamba,
};
