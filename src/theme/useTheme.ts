import { useColorScheme } from 'react-native';
import { useSettingsStore } from '@/stores/settings';
import { darkPalette, lightPalette, type Palette } from './palette';

export function useTheme(): Palette {
  const system = useColorScheme();
  const mode = useSettingsStore((s) => s.themeMode);
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  return dark ? darkPalette : lightPalette;
}
