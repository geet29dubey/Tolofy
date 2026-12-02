import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Card, ChoiceRow, MaterialPicker, NumberPad, PadField, StatusChip, TextField } from '@/components/ui';
import { entryTotals } from '@/features/ledger/compute';
import type { Direction, PaymentMode } from '@/features/ledger/types';
import { tDynamic } from '@/i18n/dynamic';
import { space } from '@/theme';
import { useState } from 'react';
import type { VoiceDraft } from './parse';

export interface EditableDraft {
  direction: Direction | null;
  name: string;
  gradeCode: string | null;
  weight: string; // kg
  rate: string; // ₹/kg
  paymentMode: PaymentMode;
  deductions: VoiceDraft['deductions'];
}

export const toEditable = (d: VoiceDraft): EditableDraft => ({
  direction: d.direction,
  name: d.counterpartyName ?? '',
  gradeCode: d.gradeCode,
  weight: d.weightTenths != null ? String(d.weightTenths / 10) : '',
  rate: d.ratePaise != null ? String(d.ratePaise / 100) : '',
  paymentMode: d.paymentMode ?? 'cash',
  deductions: d.deductions,
});

export function missingFields(e: EditableDraft): string[] {
  const m: string[] = [];
  if (!e.direction) m.push('direction');
  if (!e.name.trim()) m.push('counterparty');
  if (!e.gradeCode) m.push('grade');
  if (!(Number(e.weight) > 0)) m.push('weight');
  if (e.rate === '' || !(Number(e.rate) >= 0)) m.push('rate');
  return m;
}

/** Editable confirmation of what voice understood. Large figures; missing fields flagged in amber with a word. */
export function VoiceConfirmCard({ value, onChange, transcript }: { value: EditableDraft; onChange: (v: EditableDraft) => void; transcript: string }) {
  const { t } = useTranslation();
  const [pad, setPad] = useState<'weight' | 'rate'>('weight');
  const missing = missingFields(value);
  const totals = entryTotals({
    weightTenths: Math.round(Number(value.weight || 0) * 10),
    ratePaise: Math.round(Number(value.rate || 0) * 100),
    deductions: value.deductions,
    paidPaise: 0,
  });

  return (
    <Card testID="voice-confirm">
      <AppText variant="title">{t('voice.confirmTitle')}</AppText>
      <AppText variant="secondary">{`${t('voice.heard')}: “${transcript}”`}</AppText>
      {missing.length > 0 ? (
        <StatusChip status="pending" detail={t('voice.needs', { fields: missing.map((f) => tDynamic(t, `voice.fields.${f}`)).join(', ') })} />
      ) : null}
      <ChoiceRow options={['buy', 'sell'] as const} value={value.direction} onChange={(direction) => onChange({ ...value, direction })} label={(d) => t(`ledger.${d}`)} testIDPrefix="voice-dir" />
      <TextField testID="voice-name" label={value.direction === 'sell' ? t('ledger.soldTo') : t('ledger.boughtFrom')} value={value.name} onChangeText={(name) => onChange({ ...value, name })} />
      <AppText variant="bodyStrong">{t('ledger.material')}</AppText>
      <MaterialPicker selected={value.gradeCode ? [value.gradeCode] : []} multiple={false} onChange={(g) => onChange({ ...value, gradeCode: g[0] ?? null })} />
      <View style={styles.row}>
        <PadField testID="voice-weight" label={t('ledger.weight')} value={value.weight} suffix="kg" active={pad === 'weight'} onPress={() => setPad('weight')} />
        <PadField testID="voice-rate" label={t('ledger.rate')} value={value.rate} prefix="₹" active={pad === 'rate'} onPress={() => setPad('rate')} />
      </View>
      <NumberPad value={pad === 'weight' ? value.weight : value.rate} decimals={pad === 'weight' ? 1 : 2} onChange={(v) => onChange({ ...value, [pad]: v })} />
      <ChoiceRow options={['cash', 'upi', 'credit'] as const} value={value.paymentMode} onChange={(paymentMode) => onChange({ ...value, paymentMode })} label={(m) => tDynamic(t, `ledger.modes.${m}`)} />
      <View style={styles.total}>
        <AppText variant="bodyStrong">{value.direction === 'sell' ? t('ledger.netReceive') : t('ledger.netPay')}</AppText>
        <AmountText value={totals.netPaise / 100} size="lg" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
