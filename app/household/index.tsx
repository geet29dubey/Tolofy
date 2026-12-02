import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppHeader, AmountText, AppText, BilingualLabel, Button, Card, EmptyState, Screen, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { CollectorCard } from '@/features/home/CollectorCard';
import { HomeGate } from '@/features/home/HomeGate';
import { useHomeMutation, useHouseholdMe, useMyPickups } from '@/features/home/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate } from '@/lib/format';
import { space, useTheme } from '@/theme';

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
      <Stack.Screen options={{ headerShown: true, header: () => <AppHeader showProfile={false} /> }} />
      <Screen topInset={false} footer={<Button icon="add-circle" label={t('household.book')} onPress={() => router.push('/household/book')} testID="hh-book" />}>
        <AppText variant="heading">{t('home.greeting', { name: me.data?.displayName ?? '' })}</AppText>
        <AppText variant="secondary">{t('household.noFee')}</AppText>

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
        </Card>

        <BilingualLabel i18nKey="household.pickups" variant="title" />
        {pickups.data && pickups.data.length === 0 ? <EmptyState icon="cube-outline" title={t('household.noPickups')} /> : null}
        {pickups.data?.map((pk) => (
          <Card key={pk.id} onPress={() => router.push(`/household/pickup/${pk.id}`)} testID={`hh-pickup-${pk.state}`} accessibilityLabel={tDynamic(t, `household.states.${pk.state}`)}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{tDynamic(t, `household.states.${pk.state}`)}</AppText>
                <AppText variant="secondary">{pk.items.map((i) => `${gradeLabel(t, i.gradeCode)} ~${i.estKg} kg`).join(' · ')}</AppText>
                <AppText variant="secondary">{formatDate(pk.createdAt, lang)}</AppText>
              </View>
              {pk.receipt ? <AmountText value={pk.receipt.totalPaise / 100} size="md" /> : null}
            </View>
          </Card>
        ))}
        <Button variant="secondary" icon="settings-outline" label={t('settings.title')} onPress={() => router.push('/settings')} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md, alignItems: 'center' }, flex: { flex: 1, gap: 2 } });
