import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, BilingualLabel, Button, Card, EmptyState, ProgressBar, Screen } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { isSubscriptionError, NeedsTrader } from '@/features/trader/components';
import { usePools } from '@/features/trader/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatTonnesOrKg } from '@/lib/format';
import { space } from '@/theme';

export default function PoolsTab() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const q = usePools();
  return (
    <Screen topInset={false} footer={<Button icon="add-circle" label={t('trader.pools.new')} onPress={() => router.push('/trader/new-pool')} testID="new-pool" />}>
      <BilingualLabel i18nKey="trader.pools.title" variant="heading" />
      {isSubscriptionError(q.error) ? <NeedsTrader /> : null}
      {q.data && q.data.length === 0 ? <EmptyState icon="git-merge-outline" title={t('trader.pools.empty')} /> : null}
      {q.data?.map((p) => (
        <Card key={p.id} onPress={() => router.push(p.manifestId ? `/trader/load/${p.id}` : `/trader/pool/${p.id}`)} testID={`pool-${p.gradeCode}`}
          accessibilityLabel={`${gradeLabel(t, p.gradeCode)} ${formatTonnesOrKg(p.reservedKg)}`}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="title">{`${gradeLabel(t, p.gradeCode)}${p.sample ? ` ${t('common.sample')}` : ''}`}</AppText>
              <AppText variant="secondary">{[p.buyerName, formatDate(p.consolidationDate, lang)].filter(Boolean).join(' · ')}</AppText>
              <AppText variant="bodyStrong">{tDynamic(t, `trader.pools.status.${p.status}`)}</AppText>
            </View>
            {p.buyerRatePaise != null ? <AmountText value={p.buyerRatePaise / 100} perKg size="md" /> : null}
          </View>
          <ProgressBar value={p.reservedKg} target={p.targetKg} pending={p.status === 'planning'}
            label={t('trader.pools.fills', { done: formatTonnesOrKg(p.reservedKg), target: formatTonnesOrKg(p.targetKg) })} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }, flex: { flex: 1 } });
