import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, Checkbox, EmptyState, Screen, StatusChip } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { ContactActions } from '@/features/market/components/ContactActions';
import { useAcceptedOffers, useMarketMutation, useMatchedOffers } from '@/features/market/hooks';
import type { AcceptedOffer, MatchedOffer } from '@/features/market/types';
import { useSessionStore } from '@/stores/session';
import { confirmAsync } from '@/lib/dialog';
import { formatDate, formatRate, formatTonnesOrKg } from '@/lib/format';
import { space, useTheme } from '@/theme';

const LOAD_ROLES = new Set(['trader', 'aggregator']);

/**
 * Buyer view of one requirement: offers already accepted (with the seller's number),
 * then open offers ranked by the server, each with Accept / Decline.
 */
export default function RequirementOffers() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [small, setSmall] = useState(false);
  const q = useMatchedOffers(id, small);
  const accepted = useAcceptedOffers(id);
  const canRunLoads = useSessionStore((s) => s.roles.some((r) => LOAD_ROLES.has(r)));
  const accept = useMarketMutation((api, offerId: string) => api.acceptOffer(offerId));
  const decline = useMarketMutation((api, offerId: string) => api.declineOffer(offerId));
  const busy = accept.isPending || decline.isPending;

  const onAccept = async (o: MatchedOffer) => {
    const ok = await confirmAsync({ title: t('market.acceptTitle', { name: o.sellerName }), message: t('market.acceptBody'),
      confirmLabel: t('market.accept'), cancelLabel: t('common.cancel') });
    if (ok) accept.mutate(o.id);
  };
  const onDecline = async (o: MatchedOffer) => {
    const ok = await confirmAsync({ title: t('market.declineTitle', { name: o.sellerName }), confirmLabel: t('market.decline'),
      cancelLabel: t('common.cancel'), destructive: true });
    if (ok) decline.mutate(o.id);
  };

  const err = accept.error ?? decline.error;
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('market.matchTitle'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />

      {accepted.data?.length ? (
        <View style={styles.section}>
          <AppText variant="title">{t('market.acceptedTitle')}</AppText>
          <AppText variant="secondary">{t('market.acceptedNote')}</AppText>
          {accepted.data.map((a) => <AcceptedCard key={a.id} a={a} />)}
          {canRunLoads ? (
            <>
              <Button variant="secondary" icon="git-merge-outline" label={t('market.addToLoad')} onPress={() => router.push('/trader/new-pool')} testID="add-to-load" />
              <AppText variant="secondary">{t('market.loadNote')}</AppText>
            </>
          ) : null}
          <AppText variant="title">{t('market.openOffers')}</AppText>
        </View>
      ) : null}

      <AppText variant="secondary">{t('market.rankNote')}</AppText>
      <Checkbox label={t('market.includeSmall')} checked={small} onChange={setSmall} testID="include-small" />
      {err ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${err.message}`}</AppText> : null}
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
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button icon="checkmark-circle" label={t('market.accept')} disabled={busy} onPress={() => void onAccept(o)} testID={`accept-${i}`} />
            </View>
            <View style={styles.flex}>
              <Button variant="secondary" label={t('market.decline')} disabled={busy} onPress={() => void onDecline(o)} testID={`decline-${i}`} />
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function AcceptedCard({ a }: { a: AcceptedOffer }) {
  const { t, i18n } = useTranslation();
  const l = i18n.language === 'en' ? 'en' : 'hi';
  const material = gradeLabel(t, a.gradeCode);
  const rate = a.netRatePaise != null ? ` @ ${formatRate(a.netRatePaise / 100)}` : '';
  return (
    <Card testID={`accepted-${a.id}`}>
      <AppText variant="title">{a.sample && !a.sellerName.includes(t('common.sample')) ? `${a.sellerName} ${t('common.sample')}` : a.sellerName}</AppText>
      <AppText variant="secondary">{`${material} · ${formatTonnesOrKg(a.qtyKg)}${rate} · ${a.area}`}</AppText>
      <AppText variant="secondary">{`${t('market.collection')}: ${formatDate(a.collectionDate, l)} · ${t('market.acceptedOn', { date: formatDate(a.acceptedAt, l) })}`}</AppText>
      <ContactActions phone={a.sellerPhone} testID="seller"
        message={t('market.buyerMessage', { name: a.sellerName, qty: formatTonnesOrKg(a.qtyKg), material, rate })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
