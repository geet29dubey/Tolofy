import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Logo } from '@/components/ui';
import { colors, space } from '@/theme';
import { useIsStaff } from '@/features/admin/api';
import { useNextOnboardingRoute } from '@/features/onboarding/useOnboardingStep';

/** Splash: logo + primary tagline, then routes to the next onboarding step or Home. */
export default function Splash() {
  const { t } = useTranslation();
  const next = useNextOnboardingRoute();
  // Staff without a business or home account open the staff tools instead of setup.
  const staff = useIsStaff();
  const setupPending = next !== '/home' && next !== '/household' && next.startsWith('/onboarding/') && next !== '/onboarding/phone' && next !== '/onboarding/language';
  const waitForStaff = setupPending && staff.isLoading;
  const target = setupPending && staff.data ? '/admin' : next;
  useEffect(() => {
    if (waitForStaff) return;
    const id = setTimeout(() => router.replace(target as Href), 1200);
    return () => clearTimeout(id);
  }, [target, waitForStaff]);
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
