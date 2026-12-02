import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Card, LanguageToggle, Logo, Screen } from '@/components/ui';
import { setAppLanguage } from '@/i18n/setLanguage';
import { colors, fonts, space } from '@/theme';
import type { Language } from '@/stores/settings';

export default function LanguageScreen() {
  const { t } = useTranslation();
  const choose = (lng: Language) => {
    setAppLanguage(lng);
    router.replace('/onboarding/phone');
  };
  return (
    <Screen>
      <View style={styles.toggle}>
        <LanguageToggle onDark={false} />
      </View>
      <View style={styles.head}>
        <Logo size={72} />
        <AppText variant="title" color={colors.taambaDeep}>{t('common.tagline')}</AppText>
      </View>
      {/* Both languages shown: the user has not chosen yet. */}
      <AppText variant="heading">{t('language.title', { lng: 'hi' })}</AppText>
      <AppText variant="heading">{t('language.title', { lng: 'en' })}</AppText>
      <Card onPress={() => choose('hi')} testID="choose-hi" accessibilityLabel={t('language.hindi')}>
        <AppText style={styles.big}>{t('language.hindi')}</AppText>
      </Card>
      <Card onPress={() => choose('en')} testID="choose-en" accessibilityLabel={t('language.english')}>
        <AppText style={[styles.big, { fontFamily: fonts.headingBold }]}>{t('language.english')}</AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  toggle: { alignItems: 'flex-end' },
  head: { alignItems: 'center', gap: space.md, paddingVertical: space.lg },
  big: { fontFamily: fonts.hindiBold, fontSize: 32, lineHeight: 44 },
});
