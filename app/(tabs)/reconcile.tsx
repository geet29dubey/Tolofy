import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Card, EmptyState, Screen } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { isSubscriptionError, NeedsTrader } from '@/features/trader/components';
import { usePools } from '@/features/trader/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatTonnesOrKg } from '@/lib/format';

export default function ReconcileTab() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const q = usePools();
  const loads = (q.data ?? []).filter((p) => p.manifestId);
  return (
    <Screen topInset={false}>
      <BilingualLabel i18nKey="trader.recon.title" variant="heading" />
      {isSubscriptionError(q.error) ? <NeedsTrader /> : null}
      {q.data && loads.length === 0 ? <EmptyState icon="scale-outline" title={t('trader.recon.empty')} /> : null}
      {loads.map((p) => (
        <Card key={p.id} onPress={() => router.push(`/trader/load/${p.id}`)} testID={`load-${p.gradeCode}`} accessibilityLabel={gradeLabel(t, p.gradeCode)}>
          <AppText variant="title">{`${gradeLabel(t, p.gradeCode)} · ${formatTonnesOrKg(p.reservedKg)}${p.sample ? ` ${t('common.sample')}` : ''}`}</AppText>
          <AppText variant="secondary">{[p.buyerName, formatDate(p.consolidationDate, lang)].filter(Boolean).join(' · ')}</AppText>
          <AppText variant="bodyStrong">{tDynamic(t, `trader.pools.status.${p.status}`)}</AppText>
        </Card>
      ))}
    </Screen>
  );
}
