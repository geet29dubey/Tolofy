import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, EmptyState } from '@/components/ui';

/** Shown when a Trader screen is reached without an active plan (the server refuses too). */
export function NeedsTrader() {
  const { t } = useTranslation();
  return (
    <Card>
      <EmptyState icon="lock-closed-outline" title={t('trader.upgradeTitle')} body={t('trader.upgradePitch')} />
      <AppText variant="secondary" align="center">{t('trader.collectorFree')}</AppText>
      <Button label={t('trader.seePlans')} onPress={() => router.push('/subscription')} />
    </Card>
  );
}

export const isSubscriptionError = (e: unknown) => (e as { hint?: string } | null)?.hint === 'subscription_required';
