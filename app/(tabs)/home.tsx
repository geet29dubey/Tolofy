import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, BilingualLabel, Card, EmptyState, Screen, WeightText } from '@/components/ui';
import { useSessionStore } from '@/stores/session';
import { space } from '@/theme';

/**
 * Phase 1 dashboard shell. Figures are read from the local ledger in Phase 2;
 * until then they show zero rather than invented numbers.
 */
export default function HomeTab() {
  const { t } = useTranslation();
  const name = useSessionStore((s) => s.profile?.name ?? '');
  return (
    <Screen topInset={false}>
      <AppText variant="heading">{t('home.greeting', { name })}</AppText>
      <View style={styles.row}>
        <Stat labelKey="home.todayBuys" kg={0} amount={0} />
        <Stat labelKey="home.todaySales" kg={0} amount={0} />
      </View>
      <View style={styles.row}>
        <Card style={styles.flex}>
          <BilingualLabel i18nKey="home.toReceive" variant="bodyStrong" />
          <AmountText value={0} size="md" />
        </Card>
        <Card style={styles.flex}>
          <BilingualLabel i18nKey="home.toPay" variant="bodyStrong" />
          <AmountText value={0} size="md" />
        </Card>
      </View>
      <Card>
        <BilingualLabel i18nKey="home.stockOnHand" variant="title" />
        <EmptyState icon="cube-outline" title={t('home.noEntries')} />
      </Card>
      <Card>
        <BilingualLabel i18nKey="home.poolInvites" variant="title" />
        <AppText variant="secondary">0</AppText>
      </Card>
    </Screen>
  );
}

function Stat({ labelKey, kg, amount }: { labelKey: 'home.todayBuys' | 'home.todaySales'; kg: number; amount: number }) {
  return (
    <Card style={styles.flex}>
      <BilingualLabel i18nKey={labelKey} variant="bodyStrong" />
      <WeightText kg={kg} size="md" />
      <AmountText value={amount} size="md" />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1, gap: space.xs },
});
