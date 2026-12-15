import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Checkbox, Chip, EmptyState, Screen, StatusChip, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { HomeGate } from '@/features/home/HomeGate';
import { useAssignedPickups, useCollectorHome, useHomeApi, useHomeMutation, useMyRoute } from '@/features/home/hooks';
import { PickupStateChip } from '@/features/home/PickupStateChip';
import { useVerifications } from '@/features/trust/hooks';
import { dayText, windowText } from '@/features/home/slotFormat';
import type { Pickup } from '@/features/home/types';
import { collectorInviteUrl, whatsappUrl } from '@/lib/links';
import { formatDate } from '@/lib/format';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

export default function HomePickups() {
  return <HomeGate><Inner /></HomeGate>;
}

const ACTIVE = ['assigned', 'confirmed', 'en_route', 'weighed'];

function Inner() {
  const { t } = useTranslation();
  const p = useTheme();
  const me = useCollectorHome();
  const accepts = !!me.data?.profile?.accepts;
  const idCheck = useVerifications(!!me.data?.profile && !me.data.verified);
  const route = useMyRoute();
  const all = useAssignedPickups();
  const todayIds = new Set((route.data ?? []).map((r) => r.id));
  const upcoming = (all.data ?? []).filter((x) => ACTIVE.includes(x.state) && !todayIds.has(x.id));
  const past = (all.data ?? []).filter((x) => !ACTIVE.includes(x.state) && x.state !== 'requested');

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('homePickups.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <SetupCard />
      {me.data?.profile && !me.data.verified ? (
        <Card testID="hp-not-verified" onPress={() => router.push('/trust-card')}>
          <StatusChip status="pending" word={t(idCheck.data?.some((v) => v.kind === 'id_proof' && v.status === 'submitted') ? 'homePickups.underReview' : 'homePickups.notVerified')} />
          <Button variant="secondary" icon="shield-checkmark-outline" label={t('trust.verify.title')} onPress={() => router.push('/trust-card')} testID="hp-verify-id" />
        </Card>
      ) : null}

      {accepts ? (
        <>
          <AppText variant="title">{t('homePickups.route')}</AppText>
          <AppText variant="secondary">{t('homePickups.privacy')}</AppText>
          {route.data && route.data.length === 0 ? <EmptyState icon="bicycle-outline" title={t('homePickups.noStops')} /> : null}
          {route.data?.map((r, i) => <StopCard key={r.id} pk={r} n={i + 1} />)}

          <AppText variant="title">{t('homePickups.upcoming')}</AppText>
          <AppText variant="secondary">{t('homePickups.assignedNote')}</AppText>
          {upcoming.length === 0 ? <AppText variant="secondary">{t('homePickups.noMine')}</AppText> : null}
          {upcoming.map((r) => <StopCard key={r.id} pk={r} />)}
          <InviteCard />
        </>
      ) : null}

      {past.length ? <AppText variant="title">{t('homePickups.mine')}</AppText> : null}
      {past.map((m) => (
        <Card key={m.id} onPress={() => router.push(`/home-pickups/${m.id}`)} testID={`hp-mine-${m.state}`}>
          <AppText variant="bodyStrong">{`${m.householdName ?? ''} · ${m.locality}`}</AppText>
          <PickupStateChip state={m.state} waitlisted={false} />
        </Card>
      ))}
    </Screen>
  );
}

/** One stop: time, area, items; the collector accepts or declines while it is only assigned. */
function StopCard({ pk, n }: { pk: Pickup; n?: number }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const respond = useHomeMutation((api, v: { accept: boolean }) => api.respond(pk.id, v.accept, v.accept ? null : reason.trim() || null));
  return (
    <Card testID={`hp-stop-${pk.state}`} onPress={() => router.push(`/home-pickups/${pk.id}`)}>
      <View style={styles.row}>
        {n ? <AppText variant="title" style={styles.n}>{String(n)}</AppText> : null}
        <View style={styles.flex}>
          {pk.windowStart ? <AppText variant="bodyStrong">{`${dayText(t, pk.windowStart, lang)} · ${windowText(pk.windowStart, pk.windowEnd)}`}</AppText> : null}
          <AppText>{`${pk.householdName ?? ''} · ${pk.locality} · ${pk.pincode}`}</AppText>
          {pk.address ? <AppText variant="secondary">{pk.address}</AppText> : null}
          <AppText variant="secondary">{pk.items.map((i) => `${gradeLabel(t, i.gradeCode)} ~${i.estKg} kg`).join(' · ')}</AppText>
        </View>
      </View>
      <PickupStateChip state={pk.state} waitlisted={false} />
      {pk.state === 'assigned' ? (
        declining ? (
          <View style={styles.gap}>
            <TextField label={t('homePickups.declineReason')} value={reason} onChangeText={setReason} maxLength={200} testID="hp-decline-reason" />
            <AppText variant="secondary">{t('homePickups.declineNote')}</AppText>
            <Button variant="danger" label={t('homePickups.decline')} loading={respond.isPending} onPress={() => respond.mutate({ accept: false })} testID="hp-decline-send" />
          </View>
        ) : (
          <View style={styles.row}>
            <View style={styles.flex}><Button label={t('homePickups.accept')} loading={respond.isPending} onPress={() => respond.mutate({ accept: true })} testID="hp-accept" /></View>
            <View style={styles.flex}><Button variant="secondary" label={t('homePickups.decline')} onPress={() => setDeclining(true)} testID="hp-decline" /></View>
          </View>
        )
      ) : null}
      {respond.error ? <AppText color={p.errorText}>{`⚠ ${respond.error.message}`}</AppText> : null}
    </Card>
  );
}

function SetupCard() {
  const { t } = useTranslation();
  const p = useTheme();
  const api = useHomeApi();
  const profile = useSessionStore((s) => s.profile);
  const me = useCollectorHome();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [on, setOn] = useState(true);
  const [pins, setPins] = useState('');
  const [zoneIds, setZoneIds] = useState<string[]>([]);
  const zones = useQuery({ queryKey: ['home', 'zones'], queryFn: () => api.serviceZones(), enabled: editing });
  const setup = useHomeMutation((a, _: void) => a.collectorSetup({ displayName: name.trim(), accepts: on, zoneIds,
    pincodes: pins.split(/[ ,]+/).filter((x) => /^[1-9]\d{5}$/.test(x)) }));
  const startEdit = () => {
    setName(me.data?.profile?.displayName ?? profile?.name ?? '');
    setOn(me.data?.profile?.accepts ?? true);
    setPins((me.data?.pincodes.length ? me.data.pincodes : [profile?.pincode ?? '']).join(', '));
    setZoneIds(me.data?.zones.map((z) => z.id) ?? []);
    setEditing(true);
  };
  const toggleZone = (id: string) => setZoneIds(zoneIds.includes(id) ? zoneIds.filter((z) => z !== id) : [...zoneIds, id]);
  const d = me.data;
  return (
    <Card>
      <AppText variant="title">{t('homePickups.setup')}</AppText>
      {d?.profile ? (
        <>
          <AppText variant="bodyStrong" testID="partner-id">{t('homePickups.partnerId', { id: d.profile.partnerId })}</AppText>
          <AppText variant="secondary">{[d.profile.displayName, d.pincodes.join(', '), d.zones.map((z) => z.name).join(', ')].filter(Boolean).join(' · ')}</AppText>
          {d.profile.accepts ? <StatusChip status="verified" word={t('homePickups.accepts')} /> : null}
          {d.profile.rating != null ? <AppText>{t('household.rating', { rating: d.profile.rating, n: d.profile.reviews })}</AppText> : null}
        </>
      ) : null}
      {editing ? (
        <>
          <TextField testID="hp-name" label={t('homePickups.displayName')} value={name} onChangeText={setName} />
          <Checkbox testID="hp-accepts" label={t('homePickups.accepts')} checked={on} onChange={setOn} />
          <TextField testID="hp-pins" label={t('homePickups.pincodes')} value={pins} onChangeText={setPins} keyboardType="number-pad" />
          {zones.data?.length ? (
            <>
              <AppText variant="bodyStrong">{t('homePickups.zones')}</AppText>
              <View style={styles.chips}>
                {zones.data.map((z) => <Chip key={z.id} label={`${z.name} · ${z.city}`} selected={zoneIds.includes(z.id)} onPress={() => toggleZone(z.id)} testID={`hp-zone-${z.id}`} />)}
              </View>
            </>
          ) : null}
          <Button label={t('homePickups.save')} disabled={name.trim().length < 2} loading={setup.isPending} onPress={() => setup.mutate(undefined, { onSuccess: () => setEditing(false) })} testID="hp-save" />
        </>
      ) : <Button variant="secondary" label={d?.profile ? t('homePickups.save') : t('homePickups.setup')} onPress={startEdit} testID="hp-edit" />}
      {setup.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${setup.error.message}`}</AppText> : null}
    </Card>
  );
}

/** A one-time link the collector shares on WhatsApp; the household who opens it gets them as preferred collector. */
function InviteCard() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const make = useHomeMutation((api, _: void) => api.createInvite());
  return (
    <Card testID="hp-invite">
      <AppText variant="title">{t('homePickups.invite')}</AppText>
      <AppText variant="secondary">{t('homePickups.inviteNote')}</AppText>
      <Button icon="logo-whatsapp" label={t('homePickups.inviteShare')} loading={make.isPending} testID="hp-invite-share"
        onPress={() => make.mutate(undefined, { onSuccess: (r) => { void Linking.openURL(whatsappUrl(t('homePickups.inviteMessage', { url: collectorInviteUrl(r.token) }))); } })} />
      {make.data ? (
        <>
          <AppText selectable testID="hp-invite-url">{collectorInviteUrl(make.data.token)}</AppText>
          <AppText variant="secondary">{t('homePickups.inviteExpires', { date: formatDate(make.data.expiresAt, lang) })}</AppText>
        </>
      ) : null}
      {make.error ? <AppText color={p.errorText}>{`⚠ ${make.error.message}`}</AppText> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  n: { minWidth: 24 },
  gap: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
