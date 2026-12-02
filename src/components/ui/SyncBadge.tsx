import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, space, useTheme } from '@/theme';
import { AppText } from './AppText';

export type SyncState = 'synced' | 'queued' | 'failed';

const icons = { synced: 'cloud-done', queued: 'cloud-upload', failed: 'cloud-offline' } as const;

export function SyncBadge({ state }: { state: SyncState }) {
  const { t } = useTranslation();
  const p = useTheme();
  const color = state === 'failed' ? colors.brick : state === 'queued' ? p.textSecondary : p.success;
  const label = t(`common.sync.${state}`);
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      <Ionicons name={icons[state]} size={16} color={color} />
      <AppText variant="caption" color={state === 'failed' ? colors.brick : p.textSecondary}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.xs } });
