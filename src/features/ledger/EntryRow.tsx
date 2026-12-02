import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, StatusChip, SyncBadge } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { formatDate, formatKg, formatRate } from '@/lib/format';
import { radius, space, useTheme } from '@/theme';
import { entryTotals } from './compute';
import type { LedgerEntry } from './types';

export function EntryRow({ e }: { e: LedgerEntry }) {
  const { t, i18n } = useTranslation();
  const p = useTheme();
  const totals = entryTotals(e);
  const label = `${e.direction === 'buy' ? t('ledger.buy') : t('ledger.sell')} · ${e.counterpartyName}`;
  return (
    <Pressable
      testID={`entry-${e.counterpartyName}`}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${formatKg(e.weightTenths / 10)}`}
      onPress={() => router.push(`/ledger/${e.id}`)}
      style={({ pressed }) => [styles.row, { backgroundColor: p.surface, opacity: pressed ? 0.85 : 1 }]}
    >
      <Ionicons
        name={e.direction === 'buy' ? 'arrow-down-circle' : 'arrow-up-circle'}
        size={32}
        color={p.mode === 'dark' ? p.text : p.primary}
        accessibilityElementsHidden
      />
      <View style={styles.mid}>
        <AppText variant="bodyStrong" numberOfLines={1}>{label}</AppText>
        <AppText variant="secondary" numberOfLines={1}>
          {`${gradeLabel(t, e.gradeCode)} · ${formatKg(e.weightTenths / 10)} · ${formatRate(e.ratePaise / 100)}${e.sample ? ` · ${t('common.sample')}` : ''}`}
        </AppText>
        <View style={styles.badges}>
          <SyncBadge state={e.syncState} />
          <AppText variant="secondary">{formatDate(e.occurredAt, i18n.language === 'en' ? 'en' : 'hi')}</AppText>
        </View>
        {e.receiptStatus !== 'private' ? <StatusChip status={e.receiptStatus === 'confirmed' ? 'verified' : 'dispute'} /> : null}
      </View>
      <View style={styles.right}>
        <AmountText value={totals.netPaise / 100} size="md" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, minHeight: 72 },
  mid: { flex: 1, gap: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, alignItems: 'center' },
  right: { alignItems: 'flex-end', gap: space.xs },
});
