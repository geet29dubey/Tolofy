import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Checkbox, EmptyState, Screen, StatusChip, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { HomeGate } from '@/features/home/HomeGate';
import { useAssignedPickups, useCollectorHome, useHomeMutation, useOpenPickups } from '@/features/home/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatDateTime } from '@/lib/format';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

export default function HomePickups() {
  return <HomeGate><Inner /></HomeGate>;
}

function Inner() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const me = useCollectorHome();
  const accepts = !!me.data?.profile?.accepts;
  const open = useOpenPickups(accepts);
  const mine = useAssignedPickups();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [on, setOn] = useState(true);
  const [pins, setPins] = useState('');
  const setup = useHomeMutation((api, _: void) => api.collectorSetup({ displayName: name.trim(), accepts: on,
    pincodes: pins.split(/[ ,]+/).filter((x) => /^[1-9]\d{5}$/.test(x)) }));
  const accept = useHomeMutation((api, id: string) => api.collectorAction(id, 'accept'));
  const startEdit = () => {
    setName(me.data?.profile?.displayName ?? profile?.name ?? '');
    setOn(me.data?.profile?.accepts ?? true);
    setPins((me.data?.pincodes.length ? me.data.pincodes : [profile?.pincode ?? '']).join(', '));
    setEditing(true);
  };

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('homePickups.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <Card>
        <AppText variant="title">{t('homePickups.setup')}</AppText>
        {me.data?.profile ? (
          <>
            <AppText variant="bodyStrong" testID="partner-id">{t('homePickups.partnerId', { id: me.data.profile.partnerId })}</AppText>
            <AppText variant="secondary">{`${me.data.profile.displayName} · ${me.data.pincodes.join(', ')}`}</AppText>
            {accepts ? <StatusChip status="verified" word={t('homePickups.accepts')} /> : null}
            {me.data.profile.rating != null ? <AppText>{t('household.rating', { rating: me.data.profile.rating, n: me.data.profile.reviews })}</AppText> : null}
          </>
        ) : null}
        {editing ? (
          <>
            <TextField testID="hp-name" label={t('homePickups.displayName')} value={name} onChangeText={setName} />
            <Checkbox testID="hp-accepts" label={t('homePickups.accepts')} checked={on} onChange={setOn} />
            <TextField testID="hp-pins" label={t('homePickups.pincodes')} value={pins} onChangeText={setPins} keyboardType="number-pad" />
            <Button label={t('homePickups.save')} disabled={name.trim().length < 2} loading={setup.isPending} onPress={() => setup.mutate(undefined, { onSuccess: () => setEditing(false) })} testID="hp-save" />
          </>
        ) : <Button variant="secondary" label={me.data?.profile ? t('homePickups.save') : t('homePickups.setup')} onPress={startEdit} testID="hp-edit" />}
        {setup.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${setup.error.message}`}</AppText> : null}
      </Card>

      {accepts ? (
        <>
          <AppText variant="title">{t('homePickups.open')}</AppText>
          <AppText variant="secondary">{t('homePickups.privacy')}</AppText>
          {open.data && open.data.length === 0 ? <EmptyState icon="home-outline" title={t('homePickups.noOpen')} /> : null}
          {open.data?.map((o) => (
            <Card key={o.id} testID="hp-open">
              <AppText variant="bodyStrong">{`${o.locality} · ${o.pincode}`}</AppText>
              <AppText>{o.items.map((i) => `${gradeLabel(t, i.gradeCode)} ~${i.estKg} kg`).join(' · ')}</AppText>
              <AppText variant="secondary">{o.societyDrive ?? (o.windowStart ? `${formatDateTime(o.windowStart, lang)} – ${formatDateTime(o.windowEnd ?? o.windowStart, lang).split(', ')[1]}` : '')}</AppText>
              {o.preferred ? <StatusChip status="verified" word={t('homePickups.preferred')} /> : null}
              <Button label={t('homePickups.accept')} loading={accept.isPending} onPress={() => accept.mutate(o.id, { onSuccess: () => router.push(`/home-pickups/${o.id}`) })} testID="hp-accept" />
            </Card>
          ))}
        </>
      ) : null}

      <AppText variant="title">{t('homePickups.mine')}</AppText>
      {mine.data && mine.data.length === 0 ? <AppText variant="secondary">{t('homePickups.noMine')}</AppText> : null}
      {mine.data?.map((m) => (
        <Card key={m.id} onPress={() => router.push(`/home-pickups/${m.id}`)} testID={`hp-mine-${m.state}`} accessibilityLabel={m.locality}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{`${m.householdName ?? ''} · ${m.locality}`}</AppText>
              <AppText variant="secondary">{tDynamic(t, `household.states.${m.state}`)}</AppText>
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md }, flex: { flex: 1 } });
