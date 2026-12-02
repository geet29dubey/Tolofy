import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, EmptyState, Screen, StatusChip } from '@/components/ui';
import { BillingError } from '@/features/billing/provider';
import { useBilling, useSubscription } from '@/features/trader/hooks';
import { formatDate, formatINR } from '@/lib/format';
import { space, useTheme } from '@/theme';
import { useQueryClient } from '@tanstack/react-query';

export default function SubscriptionScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const q = useSubscription();
  const billing = useBilling();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const choose = async (code: string) => {
    setBusy(code);
    setMsg(null);
    try {
      const r = await billing.checkout(code);
      setMsg(r === 'opened' ? t('trader.opened') : null);
      await qc.invalidateQueries({ queryKey: ['trader'] });
    } catch (e) {
      const reason = e instanceof BillingError ? e.reason : 'failed';
      setMsg(reason === 'not_configured' ? t('trader.notConfigured') : reason === 'pilot_used' ? t('trader.pilotUsed') : reason === 'not_owner' ? t('trader.onlyOwner') : (e as Error).message || t('trader.billingFailed'));
    } finally {
      setBusy(null);
    }
  };

  const sub = q.data?.subscription;
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('settings.plan'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText>{t('trader.upgradePitch')}</AppText>
      <AppText variant="bodyStrong">{t('trader.collectorFree')}</AppText>
      {billing.isSample ? <AppText variant="secondary">{t('trader.sampleBilling')}</AppText> : null}

      {sub ? (
        <Card testID="current-plan">
          <AppText variant="secondary">{t('trader.current')}</AppText>
          <AppText variant="title">{q.data?.plans.find((pl) => pl.code === sub.planCode)?.name ?? sub.planCode}</AppText>
          <StatusChip status="verified" detail={t('trader.active')} />
          <AppText>{(sub.planCode === 'trader_pilot' || sub.cancelAtPeriodEnd ? t('trader.ends', { date: formatDate(sub.currentPeriodEnd, lang) }) : t('trader.renews', { date: formatDate(sub.currentPeriodEnd, lang) }))}</AppText>
        </Card>
      ) : null}

      {q.data?.plans.map((pl) => {
        const isCurrent = sub?.planCode === pl.code;
        const pilotBlocked = pl.code === 'trader_pilot' && q.data?.pilotUsed;
        return (
          <Card key={pl.code} testID={`plan-${pl.code}`} selected={isCurrent}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <AppText variant="title">{pl.name}</AppText>
                <AppText variant="secondary">{`${t('trader.users', { n: pl.maxUsers })} · ${t('trader.warehouses', { n: pl.maxWarehouses })}`}</AppText>
              </View>
              <View style={styles.right}>
                <AmountText value={pl.pricePaise / 100} size="md" />
                <AppText variant="secondary">{pl.billingInterval === 'month' ? t('trader.perMonth') : t('trader.oneTime')}</AppText>
              </View>
            </View>
            {pilotBlocked ? (
              <AppText variant="secondary">{t('trader.pilotUsed')}</AppText>
            ) : !isCurrent ? (
              <Button label={t('trader.choose', { name: pl.name })} onPress={() => choose(pl.code)} loading={busy === pl.code} testID={`choose-${pl.code}`} />
            ) : null}
          </Card>
        );
      })}
      {msg ? <AppText variant="bodyStrong" accessibilityRole="alert">{msg}</AppText> : null}
      <AppText variant="secondary">{t('trader.feesOnly')}</AppText>

      <AppText variant="title">{t('trader.payments')}</AppText>
      {q.data && q.data.payments.length === 0 ? <EmptyState icon="receipt-outline" title={t('trader.noPayments')} /> : null}
      {q.data?.payments.map((pm, i) => (
        <View key={i} style={styles.row}>
          <AppText style={styles.flex}>{`${formatDate(pm.paidAt, lang)} · ${q.data?.plans.find((pl) => pl.code === pm.planCode)?.name ?? pm.planCode}`}</AppText>
          <AppText variant="bodyStrong">{formatINR(pm.amountPaise / 100)}</AppText>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end' },
});
