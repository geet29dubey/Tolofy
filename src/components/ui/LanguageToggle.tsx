import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { setAppLanguage } from '@/i18n/setLanguage';
import { colors, fonts, radius, TOUCH_TARGET, useTheme } from '@/theme';
import { AppText } from './AppText';

/**
 * हिं / EN segmented toggle. `onDark` is for the green header; otherwise it
 * follows the theme so it stays visible on both light and dark cards.
 */
export function LanguageToggle({ onDark = true }: { onDark?: boolean }) {
  const { i18n, t } = useTranslation();
  const p = useTheme();
  const current = i18n.language === 'en' ? 'en' : 'hi';
  const fg = onDark ? colors.cream : p.primary;
  const activeText = onDark ? colors.hara : p.onPrimary;
  return (
    <View
      style={[styles.wrap, { borderColor: fg }]}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('common.languageToggle')}
    >
      {(['hi', 'en'] as const).map((lng) => {
        const active = current === lng;
        return (
          <Pressable
            key={lng}
            testID={`lang-${lng}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: active, selected: active }}
            aria-checked={active}
            accessibilityLabel={lng === 'hi' ? 'हिंदी' : 'English'}
            onPress={() => setAppLanguage(lng)}
            style={[styles.seg, active && { backgroundColor: fg }]}
          >
            <AppText
              style={{ fontFamily: lng === 'hi' ? fonts.hindiBold : fonts.headingBold, fontSize: 16 }}
              color={active ? activeText : fg}
            >
              {lng === 'hi' ? 'हिं' : 'EN'}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', borderWidth: 2, borderRadius: radius.pill, overflow: 'hidden' },
  seg: { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
});
