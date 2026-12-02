import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, EmptyState, Screen, StatusChip, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { isSubscriptionError, NeedsTrader } from '@/features/trader/components';
import { useTraderApi, useTraderMutation } from '@/features/trader/hooks';
import type { Settlement } from '@/features/trust/types';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatINR } from '@/lib/format';
import { space, useTheme } from '@/theme';

const chip = (s: Settlement['state']) => (s === 'paid' ? 'verified' : s === 'disputed' || s === 'overdue' ? 'dispute' : 'pending') as 'verified' | 'dispute' | 'pending';

export default function SettlementsScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const api = useTraderApi();
  const q = useQuery({ queryKey: ['trader', 'settlements'], queryFn: () => api.settlements() });
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('trust.settlements.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText variant="secondary">{t('trust.settlements.intro')}</AppText>
      {isSubscriptionError(q.error) ? <NeedsTrader /> : null}
      {q.data && q.data.length === 0 ? <EmptyState icon="wallet-outline" title={t('trust.settlements.empty')} /> : null}
      {q.data?.map((s) => <SettlementCard key={s.id} s={s} />)}
    </Screen>
  );
}

function SettlementCard({ s }: { s: Settlement }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const [open, setOpen] = useState<'pay' | 'dispute' | null>(null);
  const [amount, setAmount] = useState('');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const pay = useTraderMutation((api, _: void) => api.recordSettlementPayment(s.id, Math.round(Number(amount) * 100), ref.trim() || null, randomUUID()));
  const dispute = useTraderMutation((api, _: void) => api.setSettlementDispute(s.id, Math.round(Number(amount) * 100), note.trim()));
  const reset = () => { setOpen(null); setAmount(''); setRef(''); setNote(''); };
  const amountPaise = Math.round(Number(amount || 0) * 100);

  return (
    <Card testID={`settlement-${s.side}`}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <AppText variant="title">{s.side === 'receivable' ? t('trust.settlements.receivable', { name: s.partyName }) : t('trust.settlements.payable', { name: s.partyName })}</AppText>
          <AppText variant="secondary">{`${gradeLabel(t, s.gradeCode)} · ${t('trust.settlements.due', { date: formatDate(s.dueDate, lang) })}${s.sample ? ` · ${t('common.sample')}` : ''}`}</AppText>
        </View>
        <AmountText value={s.duePaise / 100} size="md" />
      </View>
      <StatusChip status={chip(s.state)} word={tDynamic(t, `trust.settlements.state.${s.state}`)} />
      <AppText>{t('trust.settlements.paidOf', { paid: formatINR(s.paidPaise / 100), total: formatINR(s.amountPaise / 100) })}</AppText>
      {s.disputedPaise > 0 ? <AppText variant="bodyStrong" color={p.errorText}>{`${t('trust.disputedAmount', { amount: formatINR(s.disputedPaise / 100) })}${s.disputeNote ? ` · ${s.disputeNote}` : ''}`}</AppText> : null}
      {s.payments.map((pm, i) => <AppText key={i} variant="secondary">{`${formatDate(pm.paidAt, lang)} · ${formatINR(pm.amountPaise / 100)}${pm.reference ? ` · ${pm.reference}` : ''}`}</AppText>)}
      {s.state !== 'paid' && open === null ? (
        <View style={styles.row}>
          <View style={styles.flex}><Button label={t('trust.settlements.record')} onPress={() => setOpen('pay')} testID={`pay-${s.side}`} /></View>
          <View style={styles.flex}><Button variant="secondary" label={t('trust.settlements.dispute')} onPress={() => setOpen('dispute')} testID={`dispute-settlement-${s.side}`} /></View>
        </View>
      ) : null}
      {open ? (
        <View style={styles.form}>
          <TextField testID="settle-amount" label={open === 'pay' ? t('trust.settlements.amount') : t('trust.settlements.disputeAmount')} value={amount}
            onChangeText={(v) => setAmount(v.replace(/[^\d.]/g, ''))} prefix="₹" keyboardType="decimal-pad" />
          {open === 'pay' ? (
            <TextField testID="settle-ref" label={t('trust.settlements.reference')} value={ref} onChangeText={setRef} autoCapitalize="characters" />
          ) : (
            <TextField testID="settle-note" label={t('trust.settlements.disputeNote')} value={note} onChangeText={setNote} />
          )}
          <View style={styles.row}>
            <View style={styles.flex}><Button variant="secondary" label={t('common.cancel')} onPress={reset} /></View>
            <View style={styles.flex}>
              <Button label={t('trust.settlements.save')} testID="settle-save"
                disabled={!(amountPaise > 0) || (open === 'pay' ? amountPaise > s.duePaise : amountPaise > s.amountPaise || !note.trim())}
                loading={pay.isPending || dispute.isPending}
                onPress={() => (open === 'pay' ? pay : dispute).mutate(undefined, { onSuccess: reset })} />
            </View>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md, alignItems: 'center' }, flex: { flex: 1 }, form: { gap: space.sm } });
