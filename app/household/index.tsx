import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppHeader, AmountText, AppText, BilingualLabel, Button, Card, EmptyState, MaterialThumb, Screen, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { activeMaterials } from '@/features/catalogue/seed';
import { CollectorCard } from '@/features/home/CollectorCard';
import { HomeGate } from '@/features/home/HomeGate';
import { useHomeMutation, useHouseholdMe, useMyPickups } from '@/features/home/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate } from '@/lib/format';
import { PickupStateChip } from '@/features/home/PickupStateChip';
import { dayText, windowText } from '@/features/home/slotFormat';
import { radius, space, useTheme } from '@/theme';

export default function HouseholdHome() {
  return (
    <HomeGate>
      <Inner />
    </HomeGate>
  );
}

function Inner() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const me = useHouseholdMe();
  const pickups = useMyPickups();
  const [ref, setRef] = useState('');
  const setK = useHomeMutation((api, v: string | null) => api.setKabadiwala(v));
  return (
    <>
      <Stack.Screen options={{ headerShown: true, header: () => <AppHeader showProfile profileHref="/household/profile" /> }} />
      <Screen topInset={false} footer={<Button icon="add-circle" label={t('household.book')} onPress={() => router.push('/household/book')} testID="hh-book" />}>
        <AppText variant="heading">{me.data?.displayName ? t('home.greeting', { name: me.data.displayName }) : t('home.greetingPlain')}</AppText>
        <AppText variant="secondary">{t('household.noFee')}</AppText>

        <BilingualLabel i18nKey="household.sellTitle" variant="title" />
        <AppText variant="secondary">{t('household.sellHint')}</AppText>
        <View style={styles.grid}>
          {activeMaterials().map((m) => (
            <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={tDynamic(t, m.labelKey)} testID={`hh-sell-${m.id}`}
              onPress={() => router.push(`/household/book?material=${m.id}`)} style={[styles.tile, { backgroundColor: p.surface, borderColor: p.border }]}>
              <MaterialThumb code={m.id} size={112} />
              <AppText variant="bodyStrong" align="center">{tDynamic(t, m.labelKey)}</AppText>
            </Pressable>
          ))}
        </View>
        <Button variant="secondary" icon="pricetags-outline" label={t('household.rateList')} onPress={() => router.push('/household/rates')} testID="hh-rates" />

        <Card>
          <BilingualLabel i18nKey="household.myKabadiwala" variant="title" />
          {me.data?.myKabadiwala ? (
            <>
              <CollectorCard c={me.data.myKabadiwala} />
              <Button variant="secondary" label={t('household.clearKabadiwala')} onPress={() => setK.mutate(null)} />
            </>
          ) : (
            <>
              <AppText variant="secondary">{t('household.noKabadiwala')}</AppText>
              <TextField testID="hh-partner" label={t('household.partnerRef')} value={ref} onChangeText={setRef} autoCapitalize="characters" />
              <Button variant="secondary" label={t('household.setKabadiwala')} disabled={ref.trim().length < 6} loading={setK.isPending}
                onPress={() => setK.mutate(ref.trim(), { onSuccess: () => setRef('') })} testID="hh-set-kabadiwala" />
              {setK.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${setK.error.message}`}</AppText> : null}
            </>
          )}
          <AppText variant="secondary">{t('household.preferredNote')}</AppText>
          {me.data?.keptCollector ? (
            <View testID="hh-kept">
              <AppText variant="bodyStrong">{t('household.keptCollector')}</AppText>
              <CollectorCard c={me.data.keptCollector} />
            </View>
          ) : null}
        </Card>

        <BilingualLabel i18nKey="household.pickups" variant="title" />
        {pickups.data && pickups.data.length === 0 ? <EmptyState icon="cube-outline" title={t('household.noPickups')} /> : null}
        {pickups.data?.map((pk) => (
          <Card key={pk.id} onPress={() => router.push(`/household/pickup/${pk.id}`)} testID={`hh-pickup-${pk.state}`}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <PickupStateChip state={pk.state} waitlisted={pk.waitlisted} />
                {pk.windowStart && !pk.waitlisted ? <AppText variant="bodyStrong">{`${dayText(t, pk.windowStart, lang)} · ${windowText(pk.windowStart, pk.windowEnd)}`}</AppText> : null}
                {pk.collector ? <AppText>{pk.collector.displayName}</AppText> : null}
                <AppText variant="secondary">{pk.items.map((i) => `${gradeLabel(t, i.gradeCode)} ~${i.estKg} kg`).join(' · ')}</AppText>
                <AppText variant="secondary">{formatDate(pk.createdAt, lang)}</AppText>
              </View>
              {pk.receipt ? <AmountText value={pk.receipt.totalPaise / 100} size="md" /> : null}
            </View>
          </Card>
        ))}
        <Button variant="secondary" icon="person-circle-outline" label={t('household.profile.open')} onPress={() => router.push('/household/profile')} testID="hh-open-profile" />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  flex: { flex: 1, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: { flexBasis: '45%', flexGrow: 1, alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: 1 },
});
