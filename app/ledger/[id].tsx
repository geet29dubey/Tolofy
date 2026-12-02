import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, ChoiceRow, EmptyState, NumberPad, PadField, Screen, SyncBadge, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { entryTotals, latestVersionMap } from '@/features/ledger/compute';
import { useAddPayment, useLedger } from '@/features/ledger/hooks';
import { receiptFromEntry } from '@/features/receipts/model';
import { ReceiptCard } from '@/features/receipts/ReceiptCard';
import { shareReceiptImage, shareReceiptLink, shareReceiptPdf } from '@/features/receipts/share';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatDateTime, formatINR, formatKg, formatRate } from '@/lib/format';
import { receiptUrl } from '@/lib/links';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

export default function EntryDetail() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { all, payments, isLoading } = useLedger();
  const business = useSessionStore((s) => s.profile?.name ?? 'Tolofy');
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<'cash' | 'upi'>('cash');
  const [ref, setRef] = useState('');
  const addPayment = useAddPayment();

  const entry = all.find((e) => e.id === id);
  if (!entry) {
    return (
      <Screen topInset={false}>
        <Stack.Screen options={{ headerShown: true, title: t('receipt.title') }} />
        {isLoading ? null : <EmptyState icon="alert-circle-outline" title={t('receipt.notFound')} />}
      </Screen>
    );
  }

  const latest = latestVersionMap(all);
  const isLatest = latest.get(entry.id) === entry.id;
  const chainPayments = payments.filter((pm) => latest.get(pm.entryId) === latest.get(entry.id));
  const totals = entryTotals(entry, chainPayments);
  const receipt = receiptFromEntry(entry, business, chainPayments);
  const history = all
    .filter((e) => latest.get(e.id) === latest.get(entry.id) && e.id !== entry.id)
    .sort((a, b) => b.version - a.version);
  const material = gradeLabel(t, entry.gradeCode);
  const link = receiptUrl(entry.receiptToken);

  const shareText = t('receipt.shareText', {
    business,
    material,
    weight: formatKg(entry.weightTenths / 10),
    rate: formatRate(entry.ratePaise / 100),
    amount: formatINR(totals.netPaise / 100),
    link,
  });

  const amountPaise = Math.round(Number(amount || 0) * 100);
  const payValid = amountPaise > 0 && amountPaise <= totals.duePaise;
  const savePayment = async () => {
    if (!payValid) return;
    await addPayment.mutateAsync({ entryId: entry.id, amountPaise, mode, ref: ref.trim() || null });
    setPayOpen(false);
    setAmount('');
    setRef('');
  };

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('receipt.titleOther'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <View style={styles.meta}>
        <SyncBadge state={entry.syncState} />
        {!isLatest ? <AppText variant="bodyStrong" color={p.errorText}>{t('ledger.version', { v: entry.version })}</AppText> : null}
      </View>

      {/* collapsable=false keeps the native view so it can be captured as an image */}
      <View ref={cardRef} collapsable={false}>
        <ReceiptCard r={receipt} />
      </View>

      {isLatest ? (
        <>
          <Button label={t('receipt.shareLink')} onPress={() => shareReceiptLink(shareText, entry.counterpartyPhone)} testID="share-link" />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button variant="secondary" label={t('receipt.shareImage')} onPress={() => shareReceiptImage(cardRef).catch(() => undefined)} />
            </View>
            <View style={styles.flex}>
              <Button variant="secondary" label={t('receipt.sharePdf')} onPress={() => shareReceiptPdf(receipt, t, lang).catch(() => undefined)} />
            </View>
          </View>
        </>
      ) : null}

      {chainPayments.length > 0 ? (
        <Card>
          <AppText variant="title">{t('payments.list')}</AppText>
          {chainPayments.map((pm) => (
            <View key={pm.id} style={styles.payRow}>
              <View>
                <AppText>{`${formatDate(pm.paidAt, lang)} · ${tDynamic(t, `ledger.modes.${pm.mode}`)}${pm.ref ? ` · ${pm.ref}` : ''}`}</AppText>
                <SyncBadge state={pm.syncState} />
              </View>
              <AmountText value={pm.amountPaise / 100} size="md" />
            </View>
          ))}
        </Card>
      ) : null}

      {isLatest && totals.duePaise > 0 ? (
        payOpen ? (
          <Card>
            <AppText variant="title">{t('payments.record')}</AppText>
            <ChoiceRow options={['cash', 'upi'] as const} value={mode} onChange={setMode} label={(m) => tDynamic(t, `ledger.modes.${m}`)} />
            <PadField testID="field-payment" label={t('payments.amount')} value={amount} prefix="₹" active onPress={() => undefined}
              error={amount !== '' && !payValid ? t('payments.amountError') : undefined} />
            <NumberPad value={amount} onChange={setAmount} decimals={2} />
            {mode === 'upi' ? <TextField label={t('ledger.paymentRef')} value={ref} onChangeText={setRef} autoCapitalize="characters" /> : null}
            <Button label={t('payments.save')} onPress={savePayment} disabled={!payValid} loading={addPayment.isPending} testID="payment-save" />
          </Card>
        ) : (
          <Button variant="secondary" label={`${t('payments.record')} · ${t('ledger.balance')} ${formatINR(totals.duePaise / 100)}`} onPress={() => setPayOpen(true)} testID="payment-open" />
        )
      ) : null}

      {entry.receiptStatus === 'disputed' ? (
        <Button variant="danger" icon="chatbubbles-outline" label={t('trust.openDispute')} onPress={() => router.push('/disputes')} testID="entry-dispute" />
      ) : null}
      {isLatest ? (
        <Button variant="secondary" label={t('ledger.correct')} onPress={() => router.push({ pathname: '/ledger/new', params: { correct: entry.id } })} testID="entry-correct" />
      ) : null}

      {history.length > 0 ? (
        <Card>
          <AppText variant="title">{t('ledger.history')}</AppText>
          {history.map((h) => (
            <AppText key={h.id} variant="secondary">
              {`${t('ledger.version', { v: h.version })} · ${formatKg(h.weightTenths / 10)} · ${formatRate(h.ratePaise / 100)} · ${formatDateTime(h.createdAt, lang)}`}
            </AppText>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
  payRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.xs },
});
