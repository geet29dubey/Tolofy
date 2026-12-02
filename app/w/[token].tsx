import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, EmptyState, LanguageToggle, Logo, StatusChip, TextField, WeightText } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { DisputeStatusChip, DisputeThreadView } from '@/features/trust/DisputeThreadView';
import { useTrustApi, useTrustMutation } from '@/features/trust/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatDateTime, formatKg } from '@/lib/format';
import { colors, radius, space } from '@/theme';

/** The other side of a weighment confirms it, or disputes it with their own reading. No login: the link is the permission. */
export default function PublicWeighment() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const api = useTrustApi();
  const q = useQuery({ queryKey: ['public-weighment', token], queryFn: () => api.publicWeighment(token) });
  const [disputing, setDisputing] = useState(false);
  const [kg, setKg] = useState('');
  const [note, setNote] = useState('');
  const [more, setMore] = useState('');
  const ack = useTrustMutation((a, v: { action: 'confirmed' | 'disputed' }) => a.acknowledgeWeighment(token, v.action, v.action === 'disputed' ? Number(kg) : null, note.trim() || null));
  const follow = useTrustMutation((a, action: 'evidence' | 'withdraw') => a.counterpartyAction(token, action, more.trim()));
  const w = q.data;
  const answered = w && w.counterpartyStatus !== 'pending';
  const thread = w?.dispute;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ headerShown: false, title: t('trust.weight.title') }} />
      <View style={styles.top}><LanguageToggle onDark={false} /></View>
      {!q.isLoading && !w ? <EmptyState icon="alert-circle-outline" title={t('trust.weight.notFound')} /> : null}
      {w ? (
        <>
          <View style={styles.card} testID="weighment-card">
            <Logo size={36} />
            <BilingualLabel i18nKey="trust.weight.title" variant="title" inline color={colors.koyla} />
            <AppText variant="secondary" color={colors.graphite}>{t('trust.weight.recordedBy', { business: w.businessName })}</AppText>
            <AppText variant="bodyStrong" color={colors.koyla}>{`${tDynamic(t, `trader.recon.steps.${w.step}`)} · ${w.gradeName && w.gradeName !== w.gradeCode ? w.gradeName : gradeLabel(t, w.gradeCode)}`}</AppText>
            <WeightText kg={w.kg} size="xl" />
            <AppText variant="secondary" color={colors.graphite}>
              {[tDynamic(t, `trader.recon.source.${w.source}`), w.ticketNo, w.vehicleNo, formatDateTime(w.observedAt, lang), w.sample ? t('common.sample') : null].filter(Boolean).join(' · ')}
            </AppText>
            {w.counterpartyStatus === 'confirmed' ? <StatusChip status="verified" word={t('trust.weight.confirmed')} /> : null}
            {w.counterpartyStatus === 'disputed' && w.counterpartyKg != null ? <StatusChip status="dispute" word={t('trust.weight.disputed', { kg: formatKg(w.counterpartyKg) })} /> : null}
          </View>

          {w.supersededByKg != null ? (
            <AppText variant="title" align="center">{t('trust.weight.corrected', { kg: formatKg(w.supersededByKg) })}</AppText>
          ) : !answered ? (
            disputing ? (
              <>
                <TextField testID="their-kg" label={t('trust.weight.theirKg')} value={kg} onChangeText={(v) => setKg(v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" large />
                <TextField label={t('trust.weight.reason')} value={note} onChangeText={setNote} maxLength={500} />
                <Button variant="danger" label={t('trust.weight.dispute')} disabled={kg === ''} loading={ack.isPending} onPress={() => ack.mutate({ action: 'disputed' })} testID="w-dispute-send" />
                <Button variant="secondary" label={t('common.cancel')} onPress={() => setDisputing(false)} />
              </>
            ) : (
              <>
                <Button label={t('trust.weight.confirm')} loading={ack.isPending} onPress={() => ack.mutate({ action: 'confirmed' })} testID="w-confirm" />
                <Button variant="secondary" label={t('trust.weight.dispute')} onPress={() => setDisputing(true)} testID="w-dispute" />
              </>
            )
          ) : (
            <AppText variant="title" align="center" testID="w-done">
              {w.counterpartyStatus === 'confirmed' ? t('trust.weight.thanksConfirmed') : t('trust.weight.thanksDisputed', { business: w.businessName })}
            </AppText>
          )}

          {thread ? (
            <View style={styles.thread}>
              <View style={styles.head}><AppText variant="title" color={colors.koyla}>{t('trust.thread')}</AppText><DisputeStatusChip status={thread.status} /></View>
              <DisputeThreadView events={thread.events} light viewer="counterparty" businessName={w.businessName} />
              {thread.status !== 'resolved' && thread.status !== 'withdrawn' ? (
                <>
                  <TextField label={t('trust.counterpartyEvidence')} value={more} onChangeText={setMore} multiline maxLength={1000} />
                  <Button label={t('trust.send')} disabled={!more.trim()} loading={follow.isPending} onPress={() => follow.mutate('evidence', { onSuccess: () => setMore('') })} />
                  <Button variant="secondary" label={t('trust.counterpartyWithdraw')} onPress={() => follow.mutate('withdraw')} />
                </>
              ) : null}
            </View>
          ) : null}
          <AppText variant="secondary" align="center" color={colors.graphite}>{t('receipt.noGuarantee')}</AppText>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.cream },
  content: { padding: space.lg, gap: space.md, maxWidth: 520, width: '100%', alignSelf: 'center' },
  top: { alignItems: 'flex-end' },
  card: { borderWidth: 2, borderColor: colors.ret, borderRadius: radius.lg, padding: space.lg, gap: space.sm, backgroundColor: colors.cream },
  thread: { backgroundColor: colors.ret, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
