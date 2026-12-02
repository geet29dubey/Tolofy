import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, BilingualLabel, Button, Card, ChoiceRow, EmptyState, StatusChip } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { useLedger } from '@/features/ledger/hooks';
import { shareReceiptLink } from '@/features/receipts/share';
import { tDynamic } from '@/i18n/dynamic';
import { formatDate, formatINR } from '@/lib/format';
import { receiptUrl } from '@/lib/links';
import { useSessionStore } from '@/stores/session';
import { radius, space, useTheme } from '@/theme';
import { AGE_BUCKETS } from './compute';

export function DuesView() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const { dues, duesSummary, isLoading } = useLedger();
  const business = useSessionStore((s) => s.profile?.name ?? '');
  const [side, setSide] = useState<'receive' | 'pay'>('receive');
  const list = dues.filter((d) => d.side === side);
  const sum = duesSummary[side];

  return (
    <View style={styles.gap}>
      <ChoiceRow options={['receive', 'pay'] as const} value={side} onChange={setSide} label={(s) => t(`dues.${s}`)} testIDPrefix="dues" />
      <Card>
        <BilingualLabel i18nKey={side === 'receive' ? 'dues.receive' : 'dues.pay'} variant="bodyStrong" />
        <AmountText value={sum.total / 100} size="xl" />
        <View style={styles.buckets}>
          {AGE_BUCKETS.map((b) => (
            <View key={b} style={[styles.bucket, { backgroundColor: p.background }]} accessible accessibilityLabel={`${tDynamic(t, `dues.buckets.${b}`)}: ${formatINR(sum.buckets[b] / 100)}`}>
              <AppText variant="secondary">{tDynamic(t, `dues.buckets.${b}`)}</AppText>
              <AppText variant="bodyStrong" color={b === '90_plus' && sum.buckets[b] > 0 ? p.errorText : p.value}>{formatINR(sum.buckets[b] / 100)}</AppText>
            </View>
          ))}
        </View>
        {sum.disputed > 0 ? (
          <View style={styles.disputed} testID="dues-disputed">
            <StatusChip status="dispute" detail={t('dues.disputed')} />
            <AppText variant="bodyStrong">{formatINR(sum.disputed / 100)}</AppText>
          </View>
        ) : null}
        <AppText variant="secondary">{t('dues.cashflowNote')}</AppText>
      </Card>

      {!isLoading && list.length === 0 ? <EmptyState icon="checkmark-done-circle-outline" title={t('dues.none')} /> : null}
      {list.map((d) => {
        const material = gradeLabel(t, d.entry.gradeCode);
        const reminder = t('dues.reminderText', {
          name: d.entry.counterpartyName,
          business,
          amount: formatINR(d.duePaise / 100),
          material,
          date: formatDate(d.entry.occurredAt, lang),
          link: receiptUrl(d.entry.receiptToken),
        });
        return (
          <Card key={d.entry.id} testID={`due-${d.entry.counterpartyName}`}>
            <Pressable accessibilityRole="button" onPress={() => router.push(`/ledger/${d.entry.id}`)} style={styles.row}>
              <View style={styles.flex}>
                <AppText variant="title">{d.entry.counterpartyName}</AppText>
                <AppText variant="secondary">{`${material} · ${formatDate(d.entry.occurredAt, lang)} · ${t('dues.days', { n: d.ageDays })}`}</AppText>
                {d.paidPaise > 0 ? <AppText variant="secondary">{`${t('receipt.paid')} ${formatINR(d.paidPaise / 100)} / ${formatINR(d.netPaise / 100)}`}</AppText> : null}
              </View>
              <AmountText value={d.duePaise / 100} size="md" />
            </Pressable>
            {d.entry.receiptStatus === 'disputed' ? <StatusChip status="dispute" /> : null}
            {side === 'receive' ? (
              <Button variant="secondary" label={t('dues.remind')} onPress={() => shareReceiptLink(reminder, d.entry.counterpartyPhone)} testID={`remind-${d.entry.counterpartyName}`} />
            ) : null}
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  buckets: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm },
  bucket: { flexBasis: '47%', flexGrow: 1, padding: space.sm, borderRadius: radius.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm },
  flex: { flex: 1, gap: 2 },
  disputed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginBottom: space.sm },
});
