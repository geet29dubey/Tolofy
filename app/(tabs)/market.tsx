import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Card, ChoiceRow, EmptyState, Screen } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { CountdownLabel } from '@/features/market/components/Countdown';
import { InvitationCard } from '@/features/market/components/InvitationCard';
import { RequirementCard } from '@/features/market/components/RequirementCard';
import { ContactActions } from '@/features/market/components/ContactActions';
import { useCanBuy, useInvitations, useListings, useMarketApi, useMarketMutation, useMarketRequirements, useMyOffers, useMyRequirements } from '@/features/market/hooks';
import { useIsOnline } from '@/hooks/useNetwork';
import { RatesView } from '@/features/trust/RatesView';
import { useSessionStore } from '@/stores/session';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatRate, formatTonnesOrKg } from '@/lib/format';
import { space, useTheme } from '@/theme';

type Tab = 'requirements' | 'invitations' | 'offers' | 'mine' | 'listings' | 'rates';

export default function MarketTab() {
  const { t } = useTranslation();
  const p = useTheme();
  const api = useMarketApi();
  const canBuy = useCanBuy();
  const online = useIsOnline();
  const [tab, setTab] = useState<Tab>('requirements');
  const materials = useSessionStore((st) => st.profile?.materialIds ?? []);
  const tabs: Tab[] = canBuy ? ['requirements', 'invitations', 'offers', 'mine', 'listings', 'rates'] : ['requirements', 'invitations', 'offers', 'rates'];

  return (
    <Screen topInset={false}>
      <BilingualLabel i18nKey="market.title" variant="heading" />
      {api.isSample ? (
        <View style={styles.sample} accessible accessibilityLabel={t('market.sampleBanner')}>
          <Ionicons name="flask-outline" size={20} color={p.textSecondary} />
          <AppText variant="secondary" style={styles.flex}>{t('market.sampleBanner')}</AppText>
        </View>
      ) : null}
      {!online && !api.isSample ? <AppText variant="bodyStrong">{t('market.offline')}</AppText> : null}
      <ChoiceRow options={tabs} value={tab} onChange={setTab} label={(x) => tDynamic(t, `market.tabs.${x}`)} testIDPrefix="mkt" />
      {tab === 'requirements' ? <Requirements /> : null}
      {tab === 'invitations' ? <Invitations /> : null}
      {tab === 'offers' ? <Offers /> : null}
      {tab === 'mine' ? <Mine /> : null}
      {tab === 'listings' ? <Listings /> : null}
      {tab === 'rates' ? <RatesView defaultGrade={materials[0] ?? 'gatta'} /> : null}
    </Screen>
  );
}

function Requirements() {
  const { t } = useTranslation();
  const q = useMarketRequirements();
  if (q.isLoading) return null;
  if (!q.data?.length) return <EmptyState icon="business-outline" title={t('market.noRequirements')} />;
  return <View style={styles.list}>{q.data.map((r) => <RequirementCard key={r.id} r={r} />)}</View>;
}

function Invitations() {
  const { t } = useTranslation();
  const q = useInvitations();
  if (q.isLoading) return null;
  if (!q.data?.length) return <EmptyState icon="git-merge-outline" title={t('market.noInvitations')} />;
  return <View style={styles.list}>{q.data.map((i) => <InvitationCard key={i.id} inv={i} />)}</View>;
}

function Offers() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const q = useMyOffers();
  const withdraw = useMarketMutation((api, id: string) => api.withdrawOffer(id));
  if (q.isLoading) return null;
  if (!q.data?.length) return <EmptyState icon="pricetag-outline" title={t('market.noOffers')} />;
  return (
    <View style={styles.list}>
      {q.data.map((o) => (
        <Card key={o.id} testID={`my-offer-${o.gradeCode}`}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="title">{`${gradeLabel(t, o.gradeCode)} · ${formatTonnesOrKg(o.qtyKg)}`}</AppText>
              <AppText variant="secondary">{o.requirementId ? `→ ${o.buyerName ?? ''}` : t('market.listing')}</AppText>
              <AppText variant="secondary">
                {[o.netRatePaise != null ? formatRate(o.netRatePaise / 100) : null, `${t('market.collection')}: ${formatDate(o.collectionDate, lang)}`, o.sample ? t('common.sample') : null].filter(Boolean).join(' · ')}
              </AppText>
            </View>
          </View>
          <StateText label={tDynamic(t, `market.status.${o.status}`)} open={o.status === 'open'} />
          {o.status === 'accepted' ? (
            <View style={styles.list}>
              <AppText variant="bodyStrong">{t('market.sellerAccepted', { name: o.buyerName ?? '' })}</AppText>
              {o.buyerArea ? <AppText variant="secondary">{t('market.deliverTo', { area: o.buyerArea })}</AppText> : null}
              <AppText variant="secondary">{t('market.sellerNote')}</AppText>
              <ContactActions phone={o.buyerPhone} testID="buyer"
                message={t('market.sellerMessage', { name: o.buyerName ?? '', qty: formatTonnesOrKg(o.qtyKg), material: gradeLabel(t, o.gradeCode),
                  rate: o.netRatePaise != null ? ` @ ${formatRate(o.netRatePaise / 100)}` : '' })} />
            </View>
          ) : null}
          {o.status === 'open' ? <CountdownLabel expiresAt={o.expiresAt} /> : null}
          {o.status === 'open' ? <Button variant="secondary" label={t('market.withdraw')} onPress={() => withdraw.mutate(o.id)} testID={`withdraw-${o.gradeCode}`} /> : null}
        </Card>
      ))}
    </View>
  );
}

function Mine() {
  const { t } = useTranslation();
  const q = useMyRequirements();
  const reconfirm = useMarketMutation((api, id: string) => api.reconfirmRequirement(id));
  const withdraw = useMarketMutation((api, id: string) => api.withdrawRequirement(id));
  return (
    <View style={styles.list}>
      <Button icon="add-circle" label={t('market.post')} onPress={() => router.push('/market/post')} testID="post-requirement" />
      {!q.isLoading && !q.data?.length ? <EmptyState icon="document-text-outline" title={t('market.noMine')} /> : null}
      {q.data?.map((r) => (
        <Card key={r.id} testID={`mine-${r.gradeCode}`}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="title">{`${gradeLabel(t, r.gradeCode)}${r.sample ? ` ${t('common.sample')}` : ''}`}</AppText>
              <AppText variant="secondary">{`${t('market.target', { kg: formatTonnesOrKg(r.targetKg) })} · ${t('market.offers', { n: r.offerCount })}`}</AppText>
            </View>
          </View>
          <StateText label={tDynamic(t, `market.status.${r.status}`)} open={r.status === 'open'} />
          {r.status === 'open' ? <CountdownLabel expiresAt={r.expiresAt} /> : null}
          {r.status === 'open' || r.status === 'expired' ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button variant="secondary" label={t('market.reconfirm')} onPress={() => reconfirm.mutate(r.id)} testID={`reconfirm-${r.gradeCode}`} />
              </View>
              {r.status === 'open' ? (
                <View style={styles.flex}>
                  <Button label={t('market.viewOffers')} onPress={() => router.push(`/market/requirement/${r.id}`)} testID={`view-offers-${r.gradeCode}`} />
                </View>
              ) : null}
            </View>
          ) : null}
          {r.status === 'open' ? <Button variant="secondary" label={t('market.withdraw')} onPress={() => withdraw.mutate(r.id)} /> : null}
        </Card>
      ))}
    </View>
  );
}

/** Open/closed state in words with an icon; "Confirmed" is reserved for two-sided receipts. */
function StateText({ label, open }: { label: string; open: boolean }) {
  const p = useTheme();
  return (
    <View style={styles.state} accessible accessibilityLabel={label}>
      <Ionicons name={open ? 'radio-button-on' : 'remove-circle-outline'} size={18} color={open ? p.success : p.textSecondary} />
      <AppText variant="bodyStrong">{label}</AppText>
    </View>
  );
}

function Listings() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const q = useListings();
  if (q.isLoading) return null;
  if (!q.data?.length) return <EmptyState icon="cube-outline" title={t('market.noListings')} />;
  return (
    <View style={styles.list}>
      {q.data.map((l) => (
        <Card key={l.id}>
          <AppText variant="title">{`${gradeLabel(t, l.gradeCode)} · ${formatTonnesOrKg(l.qtyKg)}${l.sample ? ` ${t('common.sample')}` : ''}`}</AppText>
          <AppText variant="secondary">{`${l.sellerName} · ${l.area}`}</AppText>
          <AppText variant="secondary">
            {[l.netRatePaise != null ? formatRate(l.netRatePaise / 100) : null, `${t('market.collection')}: ${formatDate(l.collectionDate, lang)}`].filter(Boolean).join(' · ')}
          </AppText>
          <AppText variant="secondary">{t('market.confirmedRecord', { n: l.verifiedTrades })}</AppText>
          <CountdownLabel expiresAt={l.expiresAt} />
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  sample: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  state: { flexDirection: 'row', gap: space.xs, alignItems: 'center' },
});
