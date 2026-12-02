import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, ChoiceRow, EmptyState, Screen, TextField } from '@/components/ui';
import { useLedger } from '@/features/ledger/hooks';
import { DisputeStatusChip, DisputeThreadView } from '@/features/trust/DisputeThreadView';
import { pickAndUploadEvidence } from '@/features/trust/evidence';
import { useDisputes, useTrustMutation } from '@/features/trust/hooks';
import type { Dispute } from '@/features/trust/types';
import { tDynamic } from '@/i18n/dynamic';
import { formatINR, formatKg } from '@/lib/format';
import { space, useTheme } from '@/theme';

export default function DisputesScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const q = useDisputes();
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('trust.disputes'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText variant="secondary">{t('trust.flow')}</AppText>
      {q.data && q.data.length === 0 ? <EmptyState icon="happy-outline" title={t('trust.noDisputes')} /> : null}
      {q.data?.map((d) => <DisputeCard key={d.id} d={d} />)}
    </Screen>
  );
}

function DisputeCard({ d }: { d: Dispute }) {
  const { t } = useTranslation();
  const p = useTheme();
  const { all } = useLedger();
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [resolution, setResolution] = useState<'accepted' | 'rejected' | 'corrected'>('corrected');
  const open = d.status !== 'resolved' && d.status !== 'withdrawn';
  const act = useTrustMutation((api, v: { action: 'respond' | 'evidence' | 'resolve' }) =>
    api.ownerAction(d.id, v.action, note.trim(), photo, v.action === 'resolve' ? resolution : undefined));
  const done = () => { setNote(''); setPhoto(null); };
  const entry = d.subjectType === 'receipt' ? all.find((e) => e.receiptToken === d.receiptToken || e.receiptToken === d.subjectId) : undefined;

  return (
    <Card testID={`dispute-${d.subjectType}`}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <AppText variant="title">{`${tDynamic(t, `trust.subject.${d.subjectType}`)}${d.counterpartyName ? ` · ${d.counterpartyName}` : ''}`}</AppText>
          {d.disputedKg != null ? <AppText variant="bodyStrong">{t('trust.theirClaim', { kg: `${d.disputedKg > 0 ? '+' : '−'}${formatKg(Math.abs(d.disputedKg))}` })}</AppText> : null}
          {d.disputedPaise ? <AppText variant="bodyStrong">{t('trust.disputedAmount', { amount: formatINR(d.disputedPaise / 100) })}</AppText> : null}
        </View>
        <DisputeStatusChip status={d.status} />
      </View>
      <DisputeThreadView events={d.events} />
      {d.resolution ? <AppText variant="bodyStrong">{`${tDynamic(t, `trust.resolution.${d.resolution}`)}${d.resolutionNote ? ` · ${d.resolutionNote}` : ''}`}</AppText> : null}
      {entry ? <Button variant="secondary" label={t('ledger.correct')} onPress={() => router.push({ pathname: '/ledger/new', params: { correct: entry.id } })} /> : null}
      {open ? (
        <View style={styles.form}>
          <TextField testID="dispute-note" label={t('trust.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />
          <Button variant="secondary" icon="camera-outline" label={photo ? t('trust.photoAttached') : t('trust.attachPhoto')}
            onPress={async () => setPhoto(await pickAndUploadEvidence(false))} testID="dispute-photo" />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label={t('trust.respond')} disabled={!note.trim()} loading={act.isPending && act.variables?.action === 'respond'}
                onPress={() => act.mutate({ action: 'respond' }, { onSuccess: done })} testID="dispute-respond" />
            </View>
            <View style={styles.flex}>
              <Button variant="secondary" label={t('trust.addEvidence')} disabled={!note.trim() && !photo}
                onPress={() => act.mutate({ action: 'evidence' }, { onSuccess: done })} testID="dispute-evidence" />
            </View>
          </View>
          {d.status === 'responded' ? (
            <>
              <ChoiceRow options={['corrected', 'accepted', 'rejected'] as const} value={resolution} onChange={setResolution}
                label={(r) => tDynamic(t, `trust.resolution.${r}`)} testIDPrefix="resolution" />
              <Button variant="secondary" icon="checkmark-done" label={t('trust.resolve')} loading={act.isPending && act.variables?.action === 'resolve'}
                onPress={() => act.mutate({ action: 'resolve' }, { onSuccess: done })} testID="dispute-resolve" />
            </>
          ) : <AppText variant="secondary">{t('trust.answerFirst')}</AppText>}
          {act.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${act.error.message}`}</AppText> : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  form: { gap: space.sm, marginTop: space.sm },
});
