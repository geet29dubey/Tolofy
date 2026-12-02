import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, BilingualLabel, Button, Card, EmptyState, Screen, WeightText } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { useLedger } from '@/features/ledger/hooks';
import { useInvitations } from '@/features/market/hooks';
import { homeEnabled } from '@/features/home/hooks';
import { SyncStatus } from '@/features/ledger/SyncStatus';
import { formatKg } from '@/lib/format';
import { useSessionStore } from '@/stores/session';
import { space } from '@/theme';

export default function HomeTab() {
  const { t, i18n } = useTranslation();
  const other = i18n.language === 'en' ? 'hi' : 'en';
  const name = useSessionStore((s) => s.profile?.name ?? '');
  const { today, duesSummary, stock } = useLedger();
  const invites = useInvitations();
  const openInvites = (invites.data ?? []).filter((i) => i.state === 'invited' && i.poolStatus === 'planning').length;
  const topStock = stock.filter((s) => s.onHandTenths > 0).slice(0, 4);

  return (
    <Screen topInset={false}>
      <AppText variant="heading">{t('home.greeting', { name })}</AppText>
      <SyncStatus />
      <View style={styles.row}>
        <Card style={styles.flex} testID="today-buys">
          <BilingualLabel i18nKey="home.todayBuys" variant="bodyStrong" />
          <WeightText kg={today.buy.tenths / 10} size="md" />
          <AmountText value={today.buy.paise / 100} size="md" />
        </Card>
        <Card style={styles.flex} testID="today-sales">
          <BilingualLabel i18nKey="home.todaySales" variant="bodyStrong" />
          <WeightText kg={today.sell.tenths / 10} size="md" />
          <AmountText value={today.sell.paise / 100} size="md" />
        </Card>
      </View>
      <View style={styles.row}>
        <Card style={styles.flex} onPress={() => router.push('/dues')} accessibilityLabel={t('home.toReceive')} testID="home-receive">
          <BilingualLabel i18nKey="home.toReceive" variant="bodyStrong" />
          <AmountText value={duesSummary.receive.total / 100} size="md" />
        </Card>
        <Card style={styles.flex} onPress={() => router.push('/dues')} accessibilityLabel={t('home.toPay')} testID="home-pay">
          <BilingualLabel i18nKey="home.toPay" variant="bodyStrong" />
          <AmountText value={duesSummary.pay.total / 100} size="md" />
        </Card>
      </View>
      <Card onPress={() => router.push('/stock')} accessibilityLabel={t('home.stockOnHand')}>
        <BilingualLabel i18nKey="home.stockOnHand" variant="title" />
        {topStock.length === 0 ? (
          <EmptyState icon="cube-outline" title={t('home.noEntries')} />
        ) : (
          topStock.map((s) => (
            <View key={s.gradeCode} style={styles.stockRow}>
              <AppText>{gradeLabel(t, s.gradeCode)}</AppText>
              <AppText variant="bodyStrong">{formatKg(s.onHandTenths / 10)}</AppText>
            </View>
          ))
        )}
      </Card>
      {homeEnabled() ? (
        <Button variant="secondary" icon="home-outline" label={t('settings.homePickups')} onPress={() => router.push('/home-pickups')} testID="open-home-pickups" />
      ) : null}
      <Card onPress={() => router.push('/market')} accessibilityLabel={t('home.poolInvites')} testID="home-invites">
        <BilingualLabel i18nKey="home.poolInvites" variant="title" />
        <AppText variant="title">{String(openInvites)}</AppText>
      </Card>
      <Button variant="secondary" icon="mic" label={t('voice.title')} onPress={() => router.push('/ledger/voice')} testID="home-voice" />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label={t('ledger.buy')} subLabel={t('ledger.buy', { lng: other })} onPress={() => router.push({ pathname: '/ledger/new', params: { direction: 'buy' } })} testID="home-buy" />
        </View>
        <View style={styles.flex}>
          <Button label={t('ledger.sell')} subLabel={t('ledger.sell', { lng: other })} onPress={() => router.push({ pathname: '/ledger/new', params: { direction: 'sell' } })} testID="home-sell" />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1, gap: space.xs },
  stockRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space.xs },
});
