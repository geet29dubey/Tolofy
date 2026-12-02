import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Logo, StatusChip } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { tDynamic } from '@/i18n/dynamic';
import { formatDateTime, formatINR, formatKg, formatRate, toIstParts } from '@/lib/format';
import { colors, fonts, radius, space } from '@/theme';
import type { ReceiptData } from './model';

/**
 * The shareable receipt. Always drawn on the light palette (cream/ret) so the
 * image looks the same whether the sender uses dark mode or not.
 */
export function ReceiptCard({ r }: { r: ReceiptData }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const material = r.gradeName ?? gradeLabel(t, r.gradeCode);
  const weightDeds = r.deductions.filter((d) => d.kind === 'weight');
  const amountDeds = r.deductions.filter((d) => d.kind === 'amount');
  // The receipt is read by the counterparty: on our purchase they receive the money.
  const netKey = r.direction === 'buy' ? 'receipt.netToYou' : 'receipt.netAmount';
  const statusKey = r.status === 'confirmed' ? 'receipt.confirmedExplain' : r.status === 'disputed' ? 'receipt.disputedExplain' : 'receipt.privateExplain';

  return (
    <View style={styles.card} testID="receipt-card">
      <View style={styles.head}>
        <Logo size={40} />
      </View>
      <BilingualLabel i18nKey={isToday(r.occurredAt) ? 'receipt.title' : 'receipt.titleOther'} variant="title" inline color={colors.koyla} />
      <AppText variant="secondary" color={colors.graphite}>
        {`${t(r.direction === 'buy' ? 'receipt.from' : 'receipt.to', { name: r.businessName })} · ${r.counterpartyName}`}
      </AppText>

      <View style={styles.row}>
        <BilingualLabel i18nKey="receipt.weight" inline color={colors.koyla} />
        <AppText style={styles.bigNum} color={colors.taambaDeep}>{formatKg(r.weightTenths / 10)}</AppText>
      </View>
      <AppText variant="secondary" color={colors.graphite}>
        {r.sample ? `${material} · ${t('common.sample')}` : material}
      </AppText>

      {weightDeds.map((d, i) => (
        <Line key={`w${i}`} label={`${tDynamic(t, `ledger.reasons.${d.reason}`)}`} value={`− ${formatKg(d.value / 10)}`} />
      ))}
      {weightDeds.length > 0 ? <Line label={t('receipt.netWeight')} value={formatKg(r.netWeightTenths / 10)} /> : null}
      <Line label={`${t('receipt.rate')}`} value={formatRate(r.ratePaise / 100)} bilingualKey="receipt.rate" />
      <Line label={t('receipt.amount')} value={formatINR(r.grossPaise / 100)} />
      {amountDeds.map((d, i) => (
        <Line key={`a${i}`} label={tDynamic(t, `ledger.reasons.${d.reason}`)} value={`− ${formatINR(d.value / 100)}`} />
      ))}

      <View style={styles.rule} />
      <View style={styles.row}>
        <AppText variant="title" color={colors.koyla}>{tDynamic(t, netKey)}</AppText>
        <AppText style={styles.net} color={colors.taambaDeep} testID="receipt-net">{formatINR(r.netPaise / 100)}</AppText>
      </View>
      {r.paidPaise !== null && r.paidPaise > 0 && r.paidPaise < r.netPaise ? (
        <>
          <Line label={t('receipt.paid')} value={formatINR(r.paidPaise / 100)} />
          <Line label={t('receipt.balance')} value={formatINR((r.netPaise - r.paidPaise) / 100)} strong />
        </>
      ) : null}
      {r.paymentRef ? <Line label={t('receipt.ref')} value={r.paymentRef} /> : null}
      <Line label={t('receipt.date')} value={formatDateTime(r.occurredAt, lang)} />

      <StatusChip status={r.status === 'confirmed' ? 'verified' : r.status === 'disputed' ? 'dispute' : 'private'} />
      <AppText variant="secondary" color={colors.graphite}>{tDynamic(t, statusKey)}</AppText>
      {r.version > 1 ? <AppText variant="secondary" color={colors.graphite}>{t('ledger.version', { v: r.version })}</AppText> : null}
    </View>
  );
}

function isToday(iso: string): boolean {
  const a = toIstParts(iso);
  const b = toIstParts(new Date());
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

function Line({ label, value, strong, bilingualKey }: { label: string; value: string; strong?: boolean; bilingualKey?: 'receipt.rate' }) {
  return (
    <View style={styles.row}>
      {bilingualKey ? <BilingualLabel i18nKey={bilingualKey} inline color={colors.koyla} /> : <AppText color={colors.koyla}>{label}</AppText>}
      <AppText variant={strong ? 'title' : 'bodyStrong'} color={strong ? colors.taambaDeep : colors.koyla}>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.cream, borderColor: colors.ret, borderWidth: 2, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  bigNum: { fontFamily: fonts.headingBold, fontSize: 36, lineHeight: 44 },
  net: { fontFamily: fonts.headingBold, fontSize: 32, lineHeight: 40 },
  rule: { height: 2, backgroundColor: colors.ret, marginVertical: space.xs },
});
