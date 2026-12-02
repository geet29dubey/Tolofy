import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, Logo } from '@/components/ui';
import { colors, fonts, radius, space } from '@/theme';
import type { ReputationCard } from './types';

/** Reputation card: two-sided figures first, self-reported ones clearly separate. Light palette (shareable). */
export function ReputationView({ c, title, subtitle }: { c: ReputationCard; title: string; subtitle?: string }) {
  const { t } = useTranslation();
  const none = t('trust.card.none');
  return (
    <View style={styles.card} testID="reputation-card">
      <Logo size={32} />
      <AppText variant="heading" color={colors.koyla}>{title}</AppText>
      {subtitle ? <AppText variant="secondary" color={colors.graphite}>{subtitle}</AppText> : null}
      <AppText variant="secondary" color={colors.graphite}>{t('trust.card.period', { days: c.periodDays })}</AppText>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Ionicons name="checkmark-done-circle" size={22} color={colors.hara} />
          <AppText variant="bodyStrong" color={colors.hara}>{t('trust.card.twoSided')}</AppText>
        </View>
        <Stat label={t('trust.card.receipts')} value={String(c.confirmedReceipts)} />
        <Stat label={t('trust.card.weights')} value={String(c.confirmedWeighments)} />
        <Stat label={t('trust.card.settlements')} value={c.settlementsDue ? t('trust.card.onTime', { on: c.settlementsOnTime, total: c.settlementsDue }) : none} />
        <Stat label={t('trust.card.disputes')} value={c.disputesTotal ? t('trust.card.onTime', { on: c.disputesResolved, total: c.disputesTotal }) : none} />
        <Stat label={t('trust.card.loads')} value={String(c.loads)} />
        <Stat label={t('trust.card.variance')} value={c.avgLoadVariancePct != null ? `${c.avgLoadVariancePct}%` : none} />
      </View>
      <View style={[styles.section, styles.self]}>
        <Stat label={t('trust.card.selfReported')} value={String(c.selfReportedEntries)} muted />
      </View>
      <AppText variant="secondary" color={colors.graphite}>{t('trust.card.neverVerified')}</AppText>
    </View>
  );
}

function Stat({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <View style={styles.stat}>
      <AppText style={styles.flex} color={muted ? colors.graphite : colors.koyla}>{label}</AppText>
      <AppText style={{ fontFamily: fonts.headingBold, fontSize: 20 }} color={muted ? colors.graphite : colors.taambaDeep}>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.cream, borderColor: colors.ret, borderWidth: 2, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  section: { backgroundColor: colors.ret, borderRadius: radius.md, padding: space.md, gap: space.sm },
  self: { backgroundColor: colors.cream, borderWidth: 1, borderColor: colors.graphite, borderStyle: 'dashed' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  stat: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
