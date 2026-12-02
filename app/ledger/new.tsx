import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  AmountText,
  AppText,
  Button,
  Card,
  Chip,
  ChoiceRow,
  MaterialPicker,
  NumberPad,
  PadField,
  Screen,
  TextField,
} from '@/components/ui';
import { entryTotals } from '@/features/ledger/compute';
import { useAddEntry, useLedger, useUpsertCustomer } from '@/features/ledger/hooks';
import { DEDUCTION_REASONS, type Channel, type DeductionReason, type Direction, type PaymentMode } from '@/features/ledger/types';
import { tDynamic } from '@/i18n/dynamic';
import type { EditableDraft } from '@/features/voice/VoiceConfirmCard';
import { normaliseIndianMobile } from '@/lib/format';
import { space, useTheme } from '@/theme';

type DraftDeduction = { kind: 'weight' | 'amount'; reason: DeductionReason; value: string };
type PadTarget = 'weight' | 'rate' | 'paid' | `ded-${number}`;

const MODES: PaymentMode[] = ['cash', 'upi', 'credit'];
const CHANNELS: Channel[] = ['walk_in', 'phone', 'whatsapp'];
const NEW = '__new__';

/** Draft handed over from the voice confirmation card. */
function parsePrefill(raw: string | undefined): EditableDraft | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as EditableDraft;
  } catch {
    return null;
  }
}

const toTenths = (s: string) => Math.round(Number(s || 0) * 10);
const toPaise = (s: string) => Math.round(Number(s || 0) * 100);

export default function NewEntryScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const params = useLocalSearchParams<{ direction?: Direction; correct?: string; prefill?: string }>();
  const prefill = parsePrefill(params.prefill);
  const { all, customers } = useLedger();
  const original = params.correct ? all.find((e) => e.id === params.correct) : undefined;
  const direction: Direction = original?.direction ?? (params.direction === 'sell' ? 'sell' : 'buy');

  const [customerId, setCustomerId] = useState<string>(original?.customerId ?? NEW);
  const [name, setName] = useState(original && !original.customerId ? original.counterpartyName : (prefill?.name ?? ''));
  const [phone, setPhone] = useState(original?.counterpartyPhone?.replace('+91', '') ?? '');
  const [grade, setGrade] = useState<string[]>(original ? [original.gradeCode] : prefill?.gradeCode ? [prefill.gradeCode] : []);
  const [weight, setWeight] = useState(original ? String(original.weightTenths / 10) : (prefill?.weight ?? ''));
  const [rate, setRate] = useState(original ? String(original.ratePaise / 100) : (prefill?.rate ?? ''));
  const [deds, setDeds] = useState<DraftDeduction[]>(
    (original?.deductions ?? prefill?.deductions ?? []).map((d) => ({ ...d, value: String(d.kind === 'weight' ? d.value / 10 : d.value / 100) })),
  );
  const initialMode = original?.paymentMode ?? prefill?.paymentMode ?? 'cash';
  const [mode, setMode] = useState<PaymentMode>(initialMode);
  const [paid, setPaid] = useState<string | null>(original ? String(original.paidPaise / 100) : initialMode === 'credit' ? '0' : null); // null = follow net
  const [paymentRef, setPaymentRef] = useState(original?.paymentRef ?? '');
  const [channel, setChannel] = useState<Channel>(original?.channel ?? 'walk_in');
  const [pad, setPad] = useState<PadTarget>('weight');
  const [showErrors, setShowErrors] = useState(false);

  const addEntry = useAddEntry();
  const upsertCustomer = useUpsertCustomer();

  const deductions = deds.map((d) => ({ kind: d.kind, reason: d.reason, value: d.kind === 'weight' ? toTenths(d.value) : toPaise(d.value) }));
  const totals = entryTotals({ weightTenths: toTenths(weight), ratePaise: toPaise(rate), deductions, paidPaise: 0 });
  const paidPaise = mode === 'credit' ? toPaise(paid ?? '0') : paid === null ? totals.netPaise : toPaise(paid);

  const relevantCustomers = useMemo(
    () => customers.filter((c) => c.kind === 'both' || c.kind === (direction === 'buy' ? 'supplier' : 'buyer')),
    [customers, direction],
  );
  const selected = customers.find((c) => c.id === customerId);

  const errors = {
    name: customerId === NEW && !name.trim() ? t('ledger.nameRequired') : undefined,
    grade: grade.length === 0 ? t('ledger.gradeRequired') : undefined,
    weight: toTenths(weight) <= 0 ? t('ledger.weightRequired') : undefined,
    rate: rate === '' ? t('ledger.rateRequired') : undefined,
    paid: paidPaise > totals.netPaise ? t('ledger.paidTooMuch') : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);

  const padValue = (): string => {
    if (pad === 'weight') return weight;
    if (pad === 'rate') return rate;
    if (pad === 'paid') return paid ?? String(totals.netPaise / 100);
    return deds[Number(pad.slice(4))]?.value ?? '';
  };
  const onPad = (v: string) => {
    if (pad === 'weight') setWeight(v);
    else if (pad === 'rate') setRate(v);
    else if (pad === 'paid') setPaid(v);
    else {
      const i = Number(pad.slice(4));
      setDeds((ds) => ds.map((d, j) => (j === i ? { ...d, value: v } : d)));
    }
  };
  const padDecimals = pad === 'weight' || (pad.startsWith('ded-') && deds[Number(pad.slice(4))]?.kind === 'weight') ? 1 : 2;

  const save = async () => {
    setShowErrors(true);
    if (!valid) return;
    const e164 = phone ? normaliseIndianMobile(phone) : null;
    let cid: string | null = selected?.id ?? null;
    if (!cid && name.trim()) {
      // Someone new joins the private customer list automatically.
      cid = await upsertCustomer.mutateAsync({ name: name.trim(), phone: e164, kind: direction === 'buy' ? 'supplier' : 'buyer' });
    }
    const entry = await addEntry.mutateAsync({
      input: {
        direction,
        customerId: cid,
        counterpartyName: selected?.name ?? name.trim(),
        counterpartyPhone: selected?.phone ?? e164,
        gradeCode: grade[0]!,
        weightTenths: toTenths(weight),
        ratePaise: toPaise(rate),
        deductions: deductions.filter((d) => d.value > 0),
        paymentMode: mode,
        paidPaise,
        paymentRef: paymentRef.trim() || null,
        channel,
        occurredAt: original?.occurredAt,
        sample: original?.sample,
      },
      supersedes: original,
    });
    router.replace(`/ledger/${entry.id}`);
  };

  const title = original ? t('ledger.correctTitle') : direction === 'buy' ? t('ledger.newBuy') : t('ledger.newSell');

  return (
    <Screen
      topInset={false}
      footer={
        <View style={styles.footer}>
          <View style={styles.flex}>
            <AppText variant="secondary">{direction === 'buy' ? t('ledger.netPay') : t('ledger.netReceive')}</AppText>
            <AmountText value={totals.netPaise / 100} size="lg" />
          </View>
          <View style={styles.flex}>
            <Button label={t('ledger.save')} onPress={save} loading={addEntry.isPending} testID="entry-save" />
          </View>
        </View>
      }
    >
      <Stack.Screen options={{ headerShown: true, title, headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      {original ? <AppText variant="secondary">{t('ledger.correctionNote')}</AppText> : null}

      <Card>
        <AppText variant="title">{direction === 'buy' ? t('ledger.boughtFrom') : t('ledger.soldTo')}</AppText>
        <View style={styles.chips}>
          {relevantCustomers.map((c) => (
            <Chip key={c.id} label={c.name} selected={customerId === c.id} onPress={() => setCustomerId(c.id)} testID={`cust-${c.name}`} />
          ))}
          <Chip label={t('ledger.newPerson')} selected={customerId === NEW} onPress={() => setCustomerId(NEW)} testID="cust-new" />
        </View>
        {customerId === NEW ? (
          <View style={styles.gap}>
            <TextField testID="entry-name" label={t('ledger.name')} value={name} onChangeText={setName} autoCapitalize="words" error={showErrors ? errors.name : undefined} />
            <TextField testID="entry-phone" label={t('ledger.phone')} value={phone} onChangeText={(v) => setPhone(v.replace(/[^\d+ ]/g, ''))} keyboardType="phone-pad" prefix="+91" maxLength={14} />
          </View>
        ) : null}
      </Card>

      <Card>
        <AppText variant="title">{t('ledger.material')}</AppText>
        <MaterialPicker selected={grade} onChange={setGrade} multiple={false} />
        {showErrors && errors.grade ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${errors.grade}`}</AppText> : null}
      </Card>

      <Card>
        <View style={styles.row}>
          <PadField testID="field-weight" label={t('ledger.weight')} value={weight} suffix="kg" active={pad === 'weight'} onPress={() => setPad('weight')} error={showErrors ? errors.weight : undefined} />
          <PadField testID="field-rate" label={t('ledger.rate')} value={rate} prefix="₹" active={pad === 'rate'} onPress={() => setPad('rate')} error={showErrors ? errors.rate : undefined} />
        </View>
        <NumberPad value={padValue()} onChange={onPad} decimals={padDecimals} deleteLabel={t('ledger.remove')} />
        <AppText variant="secondary">{t('ledger.tapToEdit')}</AppText>
      </Card>

      <Card>
        <AppText variant="title">{t('ledger.deductions')}</AppText>
        {deds.map((d, i) => (
          <View key={i} style={styles.gap}>
            <ChoiceRow
              options={DEDUCTION_REASONS}
              value={d.reason}
              onChange={(reason) => setDeds((ds) => ds.map((x, j) => (j === i ? { ...x, reason } : x)))}
              label={(r) => tDynamic(t, `ledger.reasons.${r}`)}
              testIDPrefix={`ded-${i}-reason`}
            />
            <View style={styles.row}>
              <PadField
                testID={`field-ded-${i}`}
                label={d.kind === 'weight' ? t('ledger.deductionValueKg') : t('ledger.deductionValueRs')}
                value={d.value}
                prefix={d.kind === 'amount' ? '− ₹' : '−'}
                suffix={d.kind === 'weight' ? 'kg' : undefined}
                active={pad === `ded-${i}`}
                onPress={() => setPad(`ded-${i}`)}
              />
              <View style={styles.removeBtn}>
                <Button variant="secondary" label={t('ledger.remove')} onPress={() => { setDeds((ds) => ds.filter((_, j) => j !== i)); setPad('weight'); }} />
              </View>
            </View>
          </View>
        ))}
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button variant="secondary" label={t('ledger.addWeightDeduction')} testID="add-ded-weight" onPress={() => { setDeds((ds) => [...ds, { kind: 'weight', reason: 'moisture', value: '' }]); setPad(`ded-${deds.length}`); }} />
          </View>
          <View style={styles.flex}>
            <Button variant="secondary" label={t('ledger.addAmountDeduction')} testID="add-ded-amount" onPress={() => { setDeds((ds) => [...ds, { kind: 'amount', reason: 'freight', value: '' }]); setPad(`ded-${deds.length}`); }} />
          </View>
        </View>
      </Card>

      <Card>
        <AppText variant="title">{t('ledger.payment')}</AppText>
        <ChoiceRow options={MODES} value={mode} onChange={(m) => { setMode(m); setPaid(m === 'credit' ? '0' : null); }} label={(m) => tDynamic(t, `ledger.modes.${m}`)} testIDPrefix="mode" />
        <PadField testID="field-paid" label={t('ledger.paidNow')} value={paid ?? String(totals.netPaise / 100)} prefix="₹" active={pad === 'paid'} onPress={() => setPad('paid')} error={showErrors ? errors.paid : undefined} />
        {mode !== 'cash' ? <TextField testID="entry-ref" label={t('ledger.paymentRef')} value={paymentRef} onChangeText={setPaymentRef} autoCapitalize="characters" /> : null}
        <View style={styles.row}>
          <AppText variant="secondary">{t('ledger.balance')}</AppText>
          <AmountText value={Math.max(0, totals.netPaise - paidPaise) / 100} size="md" />
        </View>
      </Card>

      <Card>
        <AppText variant="title">{t('ledger.channel')}</AppText>
        <ChoiceRow options={CHANNELS} value={channel} onChange={setChannel} label={(c) => tDynamic(t, `ledger.channels.${c}`)} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-end' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm },
  gap: { gap: space.sm, marginTop: space.sm },
  removeBtn: { width: 110 },
});
