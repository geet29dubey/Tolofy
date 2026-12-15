import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space, TOUCH_TARGET, useTheme } from '@/theme';
import { LanguageToggle } from './LanguageToggle';
import { Logo } from './Logo';

/** Green app header: logo on its own cream panel, language toggle on the right. */
export function AppHeader({ showProfile = false, profileHref = '/me' }: { showProfile?: boolean; profileHref?: '/me' | '/household/profile' }) {
  const p = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { backgroundColor: p.header, paddingTop: insets.top + space.sm }]}>
      <Logo size={36} onDark />
      <View style={styles.right}>
        <LanguageToggle />
        {showProfile ? (
          <Pressable testID="header-profile" accessibilityRole="button" accessibilityLabel={t('tabs.profile')} onPress={() => router.push(profileHref)} style={styles.icon}>
            <Ionicons name="person-circle" size={34} color={colors.cream} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  icon: { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.sm },
});
