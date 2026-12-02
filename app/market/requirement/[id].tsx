import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Card, Checkbox, EmptyState, Screen, StatusChip } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { useMatchedOffers } from '@/features/market/hooks';
import { formatDate, formatTonnesOrKg } from '@/lib/format';
import { space, useTheme } from '@/theme';

/** Buyer view: offers on one requirement, already filtered and ranked by the server. */
export default function RequirementOffers() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [small, setSmall] = useState(false);
  const q = useMatchedOffers(id, small);
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('market.matchTitle'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText variant="secondary">{t('market.rankNote')}</AppText>
      <Checkbox label={t('market.includeSmall')} checked={small} onChange={setSmall} testID="include-small" />
      {!q.isLoading && !q.data?.length ? <EmptyState icon="pricetags-outline" title={t('market.noMatches')} /> : null}
      {q.data?.map((o, i) => (
        <Card key={o.id} testID={`match-${i}`}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="title">{`${i + 1}. ${o.sellerName}`}</AppText>
              <AppText variant="secondary">{`${gradeLabel(t, o.gradeCode)} · ${formatTonnesOrKg(o.qtyKg)} · ${o.area}`}</AppText>
              <AppText variant="secondary">{`${t('market.collection')}: ${formatDate(o.collectionDate, lang)}`}</AppText>
              <AppText variant="secondary">{t('market.confirmedRecord', { n: o.verifiedTrades })}</AppText>
            </View>
            {o.netRatePaise != null ? <AmountText value={o.netRatePaise / 100} perKg size="md" sample={o.sample} sampleLabel={t('common.sample')} /> : null}
          </View>
          {!o.meetsMinLot ? <StatusChip status="pending" detail={t('market.belowMin')} /> : null}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }, flex: { flex: 1 } });
