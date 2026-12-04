import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, ProgressBar, Screen, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { useListings, useAcceptedOffers } from '@/features/market/hooks';
import { isSubscriptionError, NeedsTrader } from '@/features/trader/components';
import { useCandidates, useLoad, useTraderMutation } from '@/features/trader/hooks';
import { loadProfit } from '@/features/trader/profit';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatINR, formatRate, formatTonnesOrKg } from '@/lib/format';
import { space, useTheme } from '@/theme';

/** Pool builder: buyer requirement → reserve compatible lots → live progress → projected margin → lock for the consolidation day. */
export default function PoolBuilder() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const load = useLoad(id);
  const planning = load.data?.pool.status === 'planning';
  const cand = useCandidates(id, !!planning);
  const listings = useListings(!!planning);
  const accepted = useAcceptedOffers(undefined, !!planning);
  const [invited, setInvited] = useState<Record<string, boolean>>({});
  const [inviteRate, setInviteRate] = useState('');

  const reserve = useTraderMutation((api, v: Parameters<typeof api.reserveLot>[1]) => api.reserveLot(id, v, randomUUID()));
  const release = useTraderMutation((api, allocationId: string) => api.releaseLot(allocationId));
  const lock = useTraderMutation((api, _: void) => api.lockPool(id));
  const invite = useTraderMutation((api, v: { orgId: string; kg: number; rate: number }) => api.inviteToPool(id, v.orgId, v.kg, v.rate, 0, 0, randomUUID()));

  if (isSubscriptionError(load.error)) return <Screen topInset={false}><NeedsTrader /></Screen>;
  const d = load.data;
  if (!d) return <Screen topInset={false}>{null}</Screen>;

  const reservedKg = d.allocations.reduce((a, l) => a + l.kg, 0);
  const { projected } = loadProfit({ allocations: d.allocations, buyerRatePaise: d.pool.buyerRatePaise, buyerDeductionPaise: 0, observations: [], costs: d.costs });
  const err = reserve.error ?? lock.error ?? release.error ?? invite.error;
  // Sellers who listed stock, plus sellers whose offers I accepted (one entry per business).
  const fromAccepted = (accepted.data ?? []).map((a) => ({ id: a.id, sellerOrgId: a.sellerOrgId, sellerName: a.sellerName, area: a.area,
    gradeCode: a.gradeCode, qtyKg: a.qtyKg, netRatePaise: a.netRatePaise, verifiedTrades: a.verifiedTrades }));
  const sellers = [...fromAccepted, ...(listings.data ?? [])]
    .filter((l) => l.gradeCode === d.pool.gradeCode)
    .filter((l, i, all) => all.findIndex((x) => x.sellerOrgId === l.sellerOrgId) === i);

  return (
    <Screen
      topInset={false}
      footer={
        planning ? (
          <Button icon="lock-closed" label={`${t('trader.pools.lock')} · ${formatDate(d.pool.consolidationDate, lang)}`} disabled={d.allocations.length === 0}
            loading={lock.isPending} onPress={() => lock.mutate()} testID="pool-lock" />
        ) : d.pool.status === 'locked' ? (
          <Button icon="car" label={t('trader.pools.dispatch')} onPress={() => router.push(`/trader/dispatch/${id}`)} testID="pool-dispatch" />
        ) : (
          <Button label={t('trader.pools.openLoad')} onPress={() => router.replace(`/trader/load/${id}`)} />
        )
      }
    >
      <Stack.Screen options={{ headerShown: true, title: gradeLabel(t, d.pool.gradeCode), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <Card>
        <AppText variant="title">{[d.pool.buyerName, d.pool.sample ? t('common.sample') : null].filter(Boolean).join(' ')}</AppText>
        <AppText variant="secondary">{`${t('trader.pools.loadDay')}: ${formatDate(d.pool.consolidationDate, lang)} · ${tDynamic(t, `trader.pools.status.${d.pool.status}`)}`}</AppText>
        <ProgressBar testID="builder-progress" value={reservedKg} target={d.pool.targetKg} pending={planning}
          label={t('trader.pools.fills', { done: formatTonnesOrKg(reservedKg), target: formatTonnesOrKg(d.pool.targetKg) })} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="secondary">{t('trader.pools.buyerRate')}</AppText>
            <AmountText value={(d.pool.buyerRatePaise ?? 0) / 100} perKg size="md" />
          </View>
          <View style={styles.flex}>
            <AppText variant="secondary">{t('trader.pools.projectedRate')}</AppText>
            <AmountText value={projected.contributionPerKgPaise / 100} perKg size="md" />
          </View>
        </View>
        <AppText variant="secondary">{`${t('trader.profit.contribution')}: ${formatINR(projected.contributionPaise / 100)} · ${t('trader.profit.breakEven')}: ${projected.breakEvenRatePaise != null ? formatRate(projected.breakEvenRatePaise / 100) : '—'}`}</AppText>
      </Card>

      <AppText variant="title">{t('trader.pools.reserved')}</AppText>
      {d.allocations.map((a) => (
        <Card key={a.id} testID={`alloc-${a.kind}`}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{a.kind === 'own_stock' ? t('trader.pools.own') : t('trader.pools.committedBy', { name: a.supplierName })}</AppText>
              <AppText variant="secondary">{`${formatTonnesOrKg(a.kg)} · ${formatRate(a.ratePaise / 100)}`}</AppText>
            </View>
            {planning ? <View style={styles.btn}><Button variant="secondary" label={t('trader.pools.release')} onPress={() => release.mutate(a.id)} /></View> : null}
          </View>
        </Card>
      ))}

      {planning ? (
        <>
          <AppText variant="title">{t('trader.pools.candidates')}</AppText>
          {cand.data && cand.data.ownStock.length === 0 && cand.data.commitments.every((c) => c.committedKg - c.allocatedKg <= 0) ? (
            <AppText variant="secondary">{t('trader.pools.noLots')}</AppText>
          ) : null}
          {cand.data?.ownStock.map((s) => {
            const kg = Math.min(s.availableKg, Math.max(0, d.pool.targetKg - reservedKg));
            return (
              <Card key={s.gradeCode} testID={`cand-own-${s.gradeCode}`}>
                <AppText variant="bodyStrong">{`${t('trader.pools.own')} · ${gradeLabel(t, s.gradeCode)}`}</AppText>
                <AppText variant="secondary">{t('trader.pools.availableAt', { kg: formatTonnesOrKg(s.availableKg), rate: formatRate(s.avgCostPaise / 100) })}</AppText>
                <Button label={t('trader.pools.reserve', { kg: formatTonnesOrKg(kg) })} disabled={kg <= 0} loading={reserve.isPending}
                  onPress={() => reserve.mutate({ kind: 'own_stock', gradeCode: s.gradeCode, kg, ratePaise: s.avgCostPaise })} testID={`reserve-own-${s.gradeCode}`} />
              </Card>
            );
          })}
          {cand.data?.commitments.filter((c) => c.committedKg - c.allocatedKg > 0).map((c) => {
            const kg = Math.min(c.committedKg - c.allocatedKg, Math.max(0, d.pool.targetKg - reservedKg));
            return (
              <Card key={c.id} testID="cand-commitment">
                <AppText variant="bodyStrong">{t('trader.pools.committedBy', { name: c.supplierName })}</AppText>
                <AppText variant="secondary">{t('trader.pools.availableAt', { kg: formatTonnesOrKg(c.committedKg - c.allocatedKg), rate: formatRate(c.ratePaise / 100) })}</AppText>
                <Button label={t('trader.pools.reserve', { kg: formatTonnesOrKg(kg) })} disabled={kg <= 0} loading={reserve.isPending}
                  onPress={() => reserve.mutate({ kind: 'commitment', commitmentId: c.id, kg })} testID="reserve-commitment" />
              </Card>
            );
          })}

          <AppText variant="title">{t('trader.pools.inviteSellers')}</AppText>
          {sellers.length === 0 ? <AppText variant="secondary">{t('trader.pools.noSellers')}</AppText> : (
            <TextField label={t('trader.pools.inviteRate')} value={inviteRate} onChangeText={(v) => setInviteRate(v.replace(/[^\d.]/g, ''))} prefix="₹" keyboardType="decimal-pad" testID="invite-rate" />
          )}
          {sellers.map((l) => (
            <Card key={l.id}>
              <AppText variant="bodyStrong">{`${l.sellerName} · ${l.area}`}</AppText>
              <AppText variant="secondary">{`${formatTonnesOrKg(l.qtyKg)}${l.netRatePaise != null ? ` · ${formatRate(l.netRatePaise / 100)}` : ''} · ${t('market.confirmedRecord', { n: l.verifiedTrades })}`}</AppText>
              {invited[l.id] ? <AppText variant="bodyStrong">{`✓ ${t('trader.pools.invited')}`}</AppText> : (
                <Button variant="secondary" label={t('trader.pools.invite', { kg: formatTonnesOrKg(l.qtyKg) })} disabled={inviteRate === ''}
                  onPress={() => invite.mutate({ orgId: l.sellerOrgId, kg: l.qtyKg, rate: Math.round(Number(inviteRate) * 100) }, { onSuccess: () => setInvited({ ...invited, [l.id]: true }) })}
                  testID={`invite-seller-${l.id}`} />
              )}
            </Card>
          ))}
          <AppText variant="secondary">{t('trader.pools.lockNote')}</AppText>
        </>
      ) : null}
      {err ? <AppText variant="bodyStrong" color={p.errorText} accessibilityRole="alert">{`⚠ ${err.message}`}</AppText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  flex: { flex: 1 },
  btn: { width: 110 },
});
