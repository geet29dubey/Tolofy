import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, ChoiceRow, Screen, StatusChip, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { HomeGate } from '@/features/home/HomeGate';
import { useHomeApi, useHomeMutation, usePickup } from '@/features/home/hooks';
import { PickupStateChip } from '@/features/home/PickupStateChip';
import { dayText, windowText } from '@/features/home/slotFormat';
import { collectorActions, itemNetPaise, pickupTotalPaise } from '@/features/home/rules';
import type { Pickup } from '@/features/home/types';
import type { CollectorAction } from '@/features/home/rules';
import { useAddEntry } from '@/features/ledger/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { confirmAsync } from '@/lib/dialog';
import { formatINR, formatIndianPhone } from '@/lib/format';
import { telUrl } from '@/lib/links';
import { space, useTheme } from '@/theme';

export default function CollectorPickup() {
  return <HomeGate><Inner /></HomeGate>;
}

const num = (v: string) => v.replace(/[^\d.]/g, '');

function Inner() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const api = useHomeApi();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const q = usePickup(id);
  const pk = q.data;
  const act = useHomeMutation((a, v: { action: CollectorAction; payload?: Record<string, unknown> }) => a.collectorAction(id, v.action, v.payload));
  const respond = useHomeMutation((a, v: { accept: boolean; reason?: string | null }) => a.respond(id, v.accept, v.reason ?? null));
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const [mode, setMode] = useState<'cash' | 'upi'>('cash');
  const [ref, setRef] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  if (!pk) return <Screen topInset={false}>{q.error ? <AppText color={p.errorText}>{`⚠ ${q.error.message}`}</AppText> : null}</Screen>;
  const windowStarted = !!pk.windowStart && Date.parse(pk.windowStart) <= q.dataUpdatedAt; // refreshed every 30 s with the pickup
  const actions = collectorActions(pk.state, pk.codeVerified, pk.paidPaise != null, windowStarted);
  const ask = async (title: string, action: CollectorAction) => {
    if (await confirmAsync({ title, confirmLabel: title, cancelLabel: t('common.cancel'), destructive: true })) act.mutate({ action });
  };

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('homePickups.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <AppText variant="heading" testID="hp-state">{tDynamic(t, `household.states.${pk.state}`)}</AppText>
      <PickupStateChip state={pk.state} waitlisted={false} />
      {pk.windowStart ? <AppText variant="bodyStrong">{`${dayText(t, pk.windowStart, lang)} · ${windowText(pk.windowStart, pk.windowEnd)}`}</AppText> : null}
      <Card testID="hp-household">
        <AppText variant="title">{pk.householdName}</AppText>
        {pk.address ? <AppText testID="hp-address">{pk.address}</AppText> : null}
        <AppText variant="secondary">{`${pk.locality} · ${pk.pincode}`}</AppText>
        {!pk.address ? <AppText variant="secondary">{t('homePickups.privacy')}</AppText> : null}
        <AppText testID="hp-phone">{phone ? formatIndianPhone(phone) : pk.phoneMasked ?? ''}</AppText>
        {phone ? <Button variant="secondary" icon="call" label={`${t('homePickups.call')} ${formatIndianPhone(phone)}`} onPress={() => Linking.openURL(telUrl(phone))} testID="hp-call" />
          : pk.phoneAvailable ? <Button variant="secondary" icon="eye-outline" label={t('homePickups.showNumber')} testID="hp-show-number"
            onPress={() => api.householdPhone(pk.id).then(setPhone, (e: Error) => setPhoneErr(e.message))} /> : null}
        {phoneErr ? <AppText color={p.errorText}>{`⚠ ${phoneErr}`}</AppText> : null}
        {pk.notes ? <AppText variant="secondary">{pk.notes}</AppText> : null}
      </Card>

      {actions.includes('accept') ? (
        <View style={styles.row}>
          <View style={styles.flex}><Button label={t('homePickups.accept')} loading={respond.isPending} onPress={() => respond.mutate({ accept: true })} testID="hp-accept" /></View>
          <View style={styles.flex}><Button variant="secondary" label={t('homePickups.decline')} testID="hp-decline"
            onPress={async () => { if (await confirmAsync({ title: t('homePickups.decline'), message: t('homePickups.declineNote'), confirmLabel: t('homePickups.decline'), cancelLabel: t('common.cancel'), destructive: true })) respond.mutate({ accept: false }); }} /></View>
        </View>
      ) : null}
      {respond.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${respond.error.message}`}</AppText> : null}
      {actions.includes('start') ? <Button icon="bicycle-outline" label={t('homePickups.start')} loading={act.isPending} onPress={() => act.mutate({ action: 'start' })} testID="hp-start" /> : null}

      {actions.includes('verify_code') ? (
        <Card>
          <TextField testID="hp-code" label={t('homePickups.enterCode')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" large />
          <Button label={t('homePickups.verify')} disabled={code.length !== 4} loading={act.isPending} testID="hp-verify"
            onPress={() => act.mutate({ action: 'verify_code', payload: { code } }, { onSuccess: (r) => setWrong(r === 'wrong_code') })} />
          {wrong ? <AppText variant="bodyStrong" color={p.errorText} accessibilityRole="alert">{`⚠ ${t('homePickups.wrongCode')}`}</AppText> : null}
        </Card>
      ) : null}

      {actions.includes('submit_weights') ? <WeighForm pk={pk} onSubmit={(items) => act.mutate({ action: 'submit_weights', payload: { items } })} busy={act.isPending} /> : (
        <Card>
          {pk.items.map((i) => (
            <View key={i.id} style={styles.line}>
              <AppText style={styles.flex}>{`${gradeLabel(t, i.gradeCode)} · ${i.actualKg != null ? `${i.actualKg} kg` : `~${i.estKg} kg`}`}</AppText>
              {i.actualKg != null ? <AppText variant="bodyStrong">{formatINR(itemNetPaise(i) / 100)}</AppText> : null}
            </View>
          ))}
          {pk.items.some((i) => i.actualKg != null) ? <AmountText value={pk.totalPaise / 100} size="lg" /> : null}
        </Card>
      )}

      {pk.state === 'weighed' && pk.paidPaise != null ? <AppText variant="bodyStrong">{t('homePickups.waitingConfirm')}</AppText> : null}
      {actions.includes('record_payment') ? (
        <Card>
          <PayPreference id={pk.id} />
          <AppText variant="bodyStrong">{t('homePickups.payMode')}</AppText>
          <ChoiceRow options={['cash', 'upi'] as const} value={mode} onChange={setMode} label={(m) => tDynamic(t, `ledger.modes.${m}`)} testIDPrefix="hp-mode" />
          {mode === 'upi' ? <TextField label={t('homePickups.payRef')} value={ref} onChangeText={setRef} autoCapitalize="characters" /> : null}
          <Button label={t('homePickups.pay', { amount: formatINR(pk.totalPaise / 100) })} loading={act.isPending} testID="hp-pay"
            onPress={() => act.mutate({ action: 'record_payment', payload: { mode, ref: ref.trim() || null } })} />
        </Card>
      ) : null}
      {pk.state === 'completed' ? <AddToHisaab pk={pk} /> : null}

      {actions.includes('household_absent') ? <Button variant="secondary" icon="home-outline" label={t('homePickups.absent')} onPress={() => ask(t('homePickups.absent'), 'household_absent')} testID="hp-absent" /> : null}
      {actions.includes('cancel') ? <Button variant="secondary" label={t('homePickups.giveUp')} onPress={() => ask(t('homePickups.giveUp'), 'cancel')} testID="hp-give-up" /> : null}
      {act.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${act.error.message}`}</AppText> : null}
    </Screen>
  );
}

/** How the household likes to be paid, and their UPI ID while the collector is at the door. */
function PayPreference({ id }: { id: string }) {
  const { t } = useTranslation();
  const api = useHomeApi();
  const q = useQuery({ queryKey: ['home', 'stop-payment', id], queryFn: () => api.stopPayment(id) });
  if (!q.data) return null;
  return (
    <View testID="hp-pay-pref">
      <AppText>{t('homePickups.payPrefers', { mode: tDynamic(t, `household.profile.payout.${q.data.payoutMode}`) })}</AppText>
      {q.data.upiId ? <AppText variant="bodyStrong" selectable testID="hp-pay-upi">{t('homePickups.payUpi', { upi: q.data.upiId })}</AppText> : null}
    </View>
  );
}

function WeighForm({ pk, onSubmit, busy }: { pk: Pickup; onSubmit: (items: unknown[]) => void; busy: boolean }) {
  const { t } = useTranslation();
  const [vals, setVals] = useState<Record<string, { kg: string; rate: string; ded: string }>>(
    () => Object.fromEntries(pk.items.map((i) => [i.id, { kg: '', rate: '', ded: '' }])),
  );
  const items = pk.items.map((i) => ({ id: i.id, actualKg: Number(vals[i.id]?.kg || 0), ratePaise: Math.round(Number(vals[i.id]?.rate || 0) * 100),
    deductionPaise: Math.round(Number(vals[i.id]?.ded || 0) * 100) }));
  const ready = pk.items.every((i) => vals[i.id]?.kg && vals[i.id]?.rate);
  const set = (id: string, k: 'kg' | 'rate' | 'ded', v: string) => setVals({ ...vals, [id]: { ...vals[id]!, [k]: num(v) } });
  return (
    <Card testID="hp-weigh">
      <AppText variant="title">{t('homePickups.weigh')}</AppText>
      {pk.items.map((i, idx) => (
        <View key={i.id} style={styles.item}>
          <AppText variant="bodyStrong">{`${gradeLabel(t, i.gradeCode)} (~${i.estKg} kg)`}</AppText>
          <View style={styles.row}>
            <View style={styles.flex}><TextField testID={`hp-kg-${idx}`} label={t('homePickups.actualKg')} value={vals[i.id]?.kg ?? ''} onChangeText={(v) => set(i.id, 'kg', v)} keyboardType="decimal-pad" /></View>
            <View style={styles.flex}><TextField testID={`hp-rate-${idx}`} label={t('homePickups.rate')} value={vals[i.id]?.rate ?? ''} onChangeText={(v) => set(i.id, 'rate', v)} prefix="₹" keyboardType="decimal-pad" /></View>
          </View>
          <TextField testID={`hp-ded-${idx}`} label={t('homePickups.deduction')} value={vals[i.id]?.ded ?? ''} onChangeText={(v) => set(i.id, 'ded', v)} prefix="₹" keyboardType="decimal-pad" />
        </View>
      ))}
      <AmountText value={pickupTotalPaise(items) / 100} size="lg" />
      <Button label={t('homePickups.submitWeights')} disabled={!ready} loading={busy} testID="hp-submit"
        onPress={() => onSubmit(items.map((i) => ({ id: i.id, actual_kg: i.actualKg, rate_paise: i.ratePaise, deduction_paise: i.deductionPaise, deduction_reason: i.deductionPaise ? 'other' : null })))} />
    </Card>
  );
}

/** The collector's own hisaab is offline-first, so a closed pickup is added to it as a normal purchase entry. */
function AddToHisaab({ pk }: { pk: Pickup }) {
  const { t } = useTranslation();
  const add = useAddEntry();
  const [done, setDone] = useState(false);
  if (done) return <StatusChip status="verified" word={t('homePickups.addedToHisaab')} />;
  return (
    <Button variant="secondary" icon="book" label={t('homePickups.addToHisaab')} loading={add.isPending} testID="hp-hisaab"
      onPress={async () => {
        for (const i of pk.items.filter((x) => (x.actualKg ?? 0) > 0)) {
          await add.mutateAsync({ input: {
            direction: 'buy', customerId: null, counterpartyName: `${pk.householdName ?? ''} (${pk.locality})`, counterpartyPhone: null,
            gradeCode: i.gradeCode, weightTenths: Math.round((i.actualKg ?? 0) * 10), ratePaise: i.ratePaise ?? 0,
            deductions: i.deductionPaise ? [{ kind: 'amount', reason: 'other', value: i.deductionPaise }] : [],
            paymentMode: pk.paymentMode ?? 'cash', paidPaise: itemNetPaise(i), paymentRef: pk.paymentRef, channel: 'phone', notes: `Home pickup ${pk.receipt?.receiptNo ?? ''}`, sample: pk.sample,
          } });
        }
        setDone(true);
      }} />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
  line: { flexDirection: 'row', gap: space.md, alignItems: 'center', paddingVertical: 4 },
  item: { gap: space.xs, marginBottom: space.sm },
});
