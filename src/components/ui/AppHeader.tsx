import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space, useTheme } from '@/theme';
import { LanguageToggle } from './LanguageToggle';
import { Logo } from './Logo';

/** Green app header: logo on its own cream panel, language toggle on the right. */
export function AppHeader() {
  const p = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { backgroundColor: p.header, paddingTop: insets.top + space.sm }]}>
      <Logo size={36} onDark />
      <LanguageToggle />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.sm },
});
