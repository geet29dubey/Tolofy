import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, ChoiceRow, Screen, TextField } from '@/components/ui';
import { shareReceiptLink } from '@/features/receipts/share';
import { useTeam, useTraderMutation } from '@/features/trader/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, normaliseIndianMobile } from '@/lib/format';
import { config } from '@/lib/config';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

export default function TeamScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const business = useSessionStore((s) => s.profile?.name ?? '');
  const team = useTeam();
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'manager' | 'worker'>('worker');
  const [ready, setReady] = useState<{ phone: string; link: string; role: string } | null>(null);
  const e164 = normaliseIndianMobile(phone);
  const invite = useTraderMutation((api, v: { phone: string; role: 'manager' | 'worker' }) => api.inviteMember(v.phone, v.role));
  const remove = useTraderMutation((api, userId: string) => api.removeMember(userId));
  const used = (team.data?.members.length ?? 0) + (team.data?.invites.length ?? 0);

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('trader.team.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      {team.data ? <AppText variant="bodyStrong" testID="seats">{t('trader.team.seats', { used, seats: team.data.seats })}</AppText> : null}
      <AppText variant="secondary">{t('trader.team.roleHelp')}</AppText>
      {team.data?.members.map((m) => (
        <Card key={m.userId}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{m.phone}</AppText>
              <AppText variant="secondary">{`${tDynamic(t, `trader.team.roles.${m.role}`)} · ${formatDate(m.joinedAt, lang)}`}</AppText>
            </View>
            {m.role !== 'owner' ? <View style={styles.btn}><Button variant="secondary" label={t('trader.team.remove')} onPress={() => remove.mutate(m.userId)} /></View> : null}
          </View>
        </Card>
      ))}
      {team.data?.invites.map((i) => (
        <Card key={i.id}>
          <AppText variant="bodyStrong">{i.phone}</AppText>
          <AppText variant="secondary">{`${tDynamic(t, `trader.team.roles.${i.role}`)} · ${t('trader.team.invited')}`}</AppText>
        </Card>
      ))}
      <Card>
        <AppText variant="title">{t('trader.team.invite')}</AppText>
        <TextField testID="team-phone" label={t('trader.team.phone')} value={phone} onChangeText={setPhone} prefix="+91" keyboardType="phone-pad" maxLength={14} />
        <AppText variant="bodyStrong">{t('trader.team.role')}</AppText>
        <ChoiceRow options={['worker', 'manager'] as const} value={role} onChange={setRole} label={(r) => tDynamic(t, `trader.team.roles.${r}`)} />
        <Button label={t('trader.team.sendInvite')} disabled={!e164} loading={invite.isPending} testID="team-invite"
          onPress={() => e164 && invite.mutate({ phone: e164, role }, { onSuccess: (token) => {
            setReady({ phone: e164, role: tDynamic(t, `trader.team.roles.${role}`), link: `${config.webBaseUrl.replace(/\/$/, '')}/join/${token}` });
            setPhone('');
          } })} />
        {invite.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${invite.error.message}`}</AppText> : null}
        {ready ? (
          <>
            <AppText variant="bodyStrong" testID="invite-ready">{t('trader.team.inviteReady', { phone: ready.phone })}</AppText>
            <Button icon="logo-whatsapp" label={t('trader.team.share')} onPress={() => shareReceiptLink(t('trader.team.inviteText', { business, role: ready.role, link: ready.link }), ready.phone)} />
          </>
        ) : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md, alignItems: 'center' }, flex: { flex: 1 }, btn: { width: 110 } });
