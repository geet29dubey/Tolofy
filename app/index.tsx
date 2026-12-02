import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Logo } from '@/components/ui';
import { colors, space } from '@/theme';
import { useNextOnboardingRoute } from '@/features/onboarding/useOnboardingStep';

/** Splash: logo + primary tagline, then routes to the next onboarding step or Home. */
export default function Splash() {
  const { t } = useTranslation();
  const next = useNextOnboardingRoute();
  useEffect(() => {
    const id = setTimeout(() => router.replace(next as Href), 1200);
    return () => clearTimeout(id);
  }, [next]);
  return (
    <View style={styles.wrap} testID="splash">
      <Logo size={120} />
      <AppText variant="title" color={colors.taambaDeep}>{t('common.tagline')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, backgroundColor: colors.cream },
});
