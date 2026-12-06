import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, MaterialThumb } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { tDynamic } from '@/i18n/dynamic';
import { formatTonnesOrKg } from '@/lib/format';
import { space } from '@/theme';
import type { MarketRequirement } from '../types';
import { CountdownLabel } from './Countdown';

export function RequirementCard({ r }: { r: MarketRequirement }) {
  const { t } = useTranslation();
  return (
    <Card testID={`req-${r.buyerName}`}>
      <View style={styles.head}>
        <MaterialThumb code={r.gradeCode} size={56} />
        <View style={styles.flex}>
          <AppText variant="title">{gradeLabel(t, r.gradeCode)}</AppText>
          <AppText variant="secondary">{`${r.buyerName} · ${r.deliveryArea}`}</AppText>
        </View>
        {r.indicativeRatePaise != null ? (
          <View style={styles.right}>
            <AmountText value={r.indicativeRatePaise / 100} perKg size="md" sample={r.sample} sampleLabel={t('common.sample')} />
            <AppText variant="secondary">{t('market.indicative')}</AppText>
          </View>
        ) : null}
      </View>
      <CountdownLabel expiresAt={r.expiresAt} />
      <AppText>{`${t('market.target', { kg: formatTonnesOrKg(r.targetKg) })} · ${t('market.lot', { min: formatTonnesOrKg(r.minLotKg), max: formatTonnesOrKg(r.maxLotKg) })}`}</AppText>
      <AppText>{[tDynamic(t, `market.freight.${r.freightTerms}`), t('market.paymentDays', { n: r.paymentDays }), r.maxMoisturePct != null ? t('market.moisture', { pct: r.maxMoisturePct }) : null].filter(Boolean).join(' · ')}</AppText>
      <AppText variant="secondary">{`${t('market.terms')}: ${r.acceptanceTerms}`}</AppText>
      <AppText variant="secondary">{t('market.confirmedRecord', { n: r.verifiedTrades })}</AppText>
      {r.myOfferId ? (
        <AppText variant="bodyStrong">{`✓ ${t('market.offered')}`}</AppText>
      ) : (
        <Button label={t('market.makeOffer')} onPress={() => router.push({ pathname: '/market/offer', params: { requirement: r.id, grade: r.gradeCode } })} testID={`offer-${r.buyerName}`} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end' },
});
