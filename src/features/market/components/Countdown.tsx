import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, StatusChip } from '@/components/ui';
import { space, useTheme } from '@/theme';
import { countdown } from '../compute';

/** "Closes in 3 d 4 h". Under a day it turns into an amber chip; it always says the time in words. */
export function CountdownLabel({ expiresAt }: { expiresAt: string }) {
  const { t } = useTranslation();
  const p = useTheme();
  const c = countdown(expiresAt);
  if (c.expired) return <StatusChip status="dispute" detail={t('market.expired')} />;
  const text = c.days > 0 ? t('market.expiresIn', { d: c.days, h: c.hours }) : t('market.expiresInHours', { h: c.hours });
  if (c.urgent) return <StatusChip status="pending" detail={text} />;
  return (
    <View style={styles.row} accessible accessibilityLabel={text}>
      <Ionicons name="time-outline" size={18} color={p.textSecondary} />
      <AppText variant="secondary">{text}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.xs } });
