import { Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ui';
import { useDbTabStore, takeOverTab } from '@/db/tabLock';
import { space, useTheme } from '@/theme';

/** Web only: shown when the records are open in another tab of this browser. */
export function TabBusyNotice() {
  const { t } = useTranslation();
  const p = useTheme();
  const busy = useDbTabStore((s) => s.busy);
  if (Platform.OS !== 'web' || !busy) return null;
  return (
    <View style={[styles.wrap, { backgroundColor: p.background }]} testID="tab-busy">
      <View style={styles.box}>
        <AppText variant="heading">{t('tabBusy.title')}</AppText>
        <AppText>{t('tabBusy.body')}</AppText>
        <Button label={t('tabBusy.useHere')} onPress={takeOverTab} testID="tab-busy-use-here" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  box: { maxWidth: 480, gap: space.lg },
});
