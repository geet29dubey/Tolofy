import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, BilingualLabel, Button, Card, Screen } from '@/components/ui';
import { useLedger } from '@/features/ledger/hooks';
import { useTraderApi, usePools } from '@/features/trader/hooks';
import { monthlyValueReport, monthOf, type MonthKey } from '@/features/trader/report';
import { formatINR, formatRate, formatTonnesOrKg } from '@/lib/format';
import { space } from '@/theme';

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर']; // i18n-review

export default function ReportsTab() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const { all, payments } = useLedger();
  const api = useTraderApi();
  const pools = usePools();
  const [month, setMonth] = useState<MonthKey>(() => monthOf(new Date().toISOString()));
  const loadIds = (pools.data ?? []).filter((p) => p.manifestId).map((p) => p.id);
  const exceptions = useQuery({
    queryKey: ['trader', 'exceptions', loadIds.join(',')],
    queryFn: async () => (await Promise.all(loadIds.map((id) => api.loadDetail(id)))).flatMap((d) => d.exceptions),
    enabled: pools.isSuccess,
  });
  const r = monthlyValueReport({ month, entries: all, payments, exceptions: exceptions.data ?? [] });
  const shift = (by: number) => setMonth((m) => {
    const idx = m.year * 12 + m.month + by;
    return { year: Math.floor(idx / 12), month: idx % 12 };
  });
  const label = `${(lang === 'hi' ? MONTHS_HI : MONTHS_EN)[month.month]} ${month.year}`;

  return (
    <Screen topInset={false}>
      <BilingualLabel i18nKey="trader.report.title" variant="heading" />
      <View style={styles.row}>
        <View style={styles.nav}><Button variant="secondary" icon="chevron-back" label="" onPress={() => shift(-1)} accessibilityHint={t('trader.report.prev')} /></View>
        <AppText variant="title" style={styles.flex} align="center" testID="report-month">{label}</AppText>
        <View style={styles.nav}><Button variant="secondary" icon="chevron-forward" label="" onPress={() => shift(1)} accessibilityHint={t('trader.report.next')} /></View>
      </View>

      <Card testID="report-margin">
        <AppText variant="bodyStrong">{t('trader.report.netPerKg')}</AppText>
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="secondary">{t('trader.report.baseline', { n: r.baseline.months })}</AppText>
            <AppText variant="title">{r.baseline.marginPaisePerKg !== null ? formatRate(r.baseline.marginPaisePerKg / 100) : '—'}</AppText>
          </View>
          <View style={styles.flex}>
            <AppText variant="secondary">{t('trader.report.current')}</AppText>
            {r.current.marginPaisePerKg !== null ? <AmountText value={r.current.marginPaisePerKg / 100} perKg size="md" /> : <AppText variant="title">—</AppText>}
            {r.current.soldKg > 0 ? <AppText variant="secondary">{t('trader.report.soldKg', { kg: formatTonnesOrKg(r.current.soldKg) })}</AppText> : null}
          </View>
        </View>
        {r.marginGainPaise !== null ? (
          <>
            <AppText variant="secondary">{t('trader.report.gain')}</AppText>
            <AmountText value={r.marginGainPaise / 100} size="lg" />
          </>
        ) : <AppText variant="secondary">{t('trader.report.noMargin')}</AppText>}
      </Card>

      <Card testID="report-recovered">
        <AppText variant="bodyStrong">{t('trader.report.recovered')}</AppText>
        <AmountText value={r.deductionsRecoveredPaise / 100} size="lg" />
        {r.deductionsWithoutEvidence > 0 ? <AppText variant="secondary">{t('trader.report.withoutEvidence', { n: r.deductionsWithoutEvidence })}</AppText> : null}
      </Card>

      <Card testID="report-overdue">
        <AppText variant="bodyStrong">{t('trader.report.overdue')}</AppText>
        <AppText variant="title">{formatINR(r.overdueCollectedPaise / 100)}</AppText>
        <AppText variant="bodyStrong">{`ⓘ ${t('trader.report.cashflow')}`}</AppText>
      </Card>
      <AppText variant="secondary">{t('trader.report.noDoubleCount')}</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.md }, flex: { flex: 1 }, nav: { width: 64 } });
