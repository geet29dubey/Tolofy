import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Button } from '@/components/ui';
import { space, useTheme } from '@/theme';
import { useLedger, useRetryFailed } from './hooks';

/** Shows how many writes are still on this phone, and offers retry for failures. */
export function SyncStatus() {
  const { t } = useTranslation();
  const p = useTheme();
  const { outbox, syncEnabled } = useLedger();
  const retry = useRetryFailed();
  if (outbox.queued === 0 && outbox.failed === 0) return null;
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <View style={styles.flex}>
        {outbox.queued > 0 ? <AppText variant="secondary">{t('sync.waiting', { n: outbox.queued })}</AppText> : null}
        {outbox.failed > 0 ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${t('sync.failed', { n: outbox.failed })}`}</AppText> : null}
        {!syncEnabled ? <AppText variant="secondary">{t('sync.devOnly')}</AppText> : null}
      </View>
      {outbox.failed > 0 ? (
        <View style={styles.btn}>
          <Button variant="secondary" label={t('sync.retry')} onPress={() => retry.mutate()} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  btn: { width: 140 },
});
