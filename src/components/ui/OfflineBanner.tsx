import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, space } from '@/theme';
import { useIsOnline } from '@/hooks/useNetwork';
import { AppText } from './AppText';

export function OfflineBanner({ forceVisible }: { forceVisible?: boolean }) {
  const online = useIsOnline();
  const { t } = useTranslation();
  if (online && !forceVisible) return null;
  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="cloud-offline" size={20} color={colors.koyla} />
      <AppText variant="bodyStrong" color={colors.koyla} style={styles.text}>{t('common.offline')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.amber, paddingHorizontal: space.lg, paddingVertical: space.sm },
  text: { flex: 1 },
});
