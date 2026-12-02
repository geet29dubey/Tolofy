import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, StatusChip } from '@/components/ui';
import { colors, radius, space, useTheme } from '@/theme';
import type { CollectorIdentity } from './types';

/** Who is coming: name, partner ID, checks and record — shown to the household before the visit. */
export function CollectorCard({ c }: { c: CollectorIdentity }) {
  const { t } = useTranslation();
  const p = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: p.surface }]} testID="collector-card">
      <View style={[styles.avatar, { backgroundColor: colors.hara }]}>
        <Ionicons name="person" size={32} color={colors.cream} accessibilityElementsHidden />
      </View>
      <View style={styles.flex}>
        <AppText variant="title">{c.displayName}</AppText>
        <AppText variant="bodyStrong">{t('household.partnerId', { id: c.partnerId })}</AppText>
        {c.verified.length ? <StatusChip status="verified" word={t('household.verifiedDocs')} /> : null}
        <AppText variant="secondary">
          {[c.rating != null ? t('household.rating', { rating: c.rating, n: c.reviews }) : null, t('market.confirmedRecord', { n: c.confirmedReceipts })].filter(Boolean).join(' · ')}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.lg, alignItems: 'center' },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
});
