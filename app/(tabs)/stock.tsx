import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';
import { AppText, BilingualLabel, Button, Card, EmptyState, Screen, WeightText } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { useLedger } from '@/features/ledger/hooks';
import { formatDate, formatKg } from '@/lib/format';
import { space, useTheme } from '@/theme';

export default function StockTab() {
  const { t, i18n } = useTranslation();
  const p = useTheme();
  const { stock, isLoading } = useLedger();
  const total = stock.reduce((a, s) => a + Math.max(0, s.onHandTenths), 0);
  return (
    <Screen topInset={false}>
      <BilingualLabel i18nKey="stock.title" variant="heading" />
      {!isLoading && stock.length === 0 ? (
        <EmptyState icon="cube-outline" title={t('stock.empty')} body={t('stock.emptyBody')} />
      ) : (
        <>
          <Card>
            <BilingualLabel i18nKey="stock.total" variant="bodyStrong" />
            <WeightText kg={total / 10} size="xl" />
          </Card>
          {stock.map((s) => (
            <Card key={s.gradeCode} testID={`stock-${s.gradeCode}`}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <AppText variant="title">{gradeLabel(t, s.gradeCode)}</AppText>
                  <AppText variant="secondary">
                    {`${t('stock.bought')} ${formatKg(s.boughtTenths / 10)} · ${t('stock.sold')} ${formatKg(s.soldTenths / 10)}`}
                  </AppText>
                  {s.lastMovementAt ? <AppText variant="secondary">{formatDate(s.lastMovementAt, i18n.language === 'en' ? 'en' : 'hi')}</AppText> : null}
                </View>
                <WeightText kg={s.onHandTenths / 10} size="lg" />
              </View>
              {s.onHandTenths < 0 ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${t('stock.negative')}`}</AppText> : null}
              {s.onHandTenths > 0 ? (
                <Button variant="secondary" icon="megaphone-outline" label={t('market.shareStock')} testID={`share-stock-${s.gradeCode}`}
                  onPress={() => router.push({ pathname: '/market/offer', params: { grade: s.gradeCode } })} />
              ) : null}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.md }, flex: { flex: 1, gap: 2 } });
