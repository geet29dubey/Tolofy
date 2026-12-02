import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, Card, EmptyState, MaterialPicker } from '@/components/ui';
import { formatRate } from '@/lib/format';
import { space, useTheme } from '@/theme';
import { useRates, useTrustApi } from './hooks';
import { regionName } from './regions';

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर']; // i18n-review

/** Read-only historical aggregates by grade, region and month. Thin cells are hidden on the server. */
export function RatesView({ defaultGrade }: { defaultGrade: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const api = useTrustApi();
  const [grade, setGrade] = useState<string[]>([defaultGrade]);
  const q = useRates(grade[0] ?? defaultGrade);
  const monthLabel = (iso: string) => {
    const [y, m] = iso.split('-').map(Number);
    return `${(lang === 'hi' ? MONTHS_HI : MONTHS_EN)[(m ?? 1) - 1]} ${y}`;
  };

  return (
    <View style={styles.gap}>
      <AppText variant="title">{t('trust.rates.title')}</AppText>
      <AppText variant="secondary">{t('trust.rates.intro')}</AppText>
      {api.isSample ? <AppText variant="secondary">{`🧪 ${t('trust.rates.sample')}`}</AppText> : null}
      <MaterialPicker selected={grade} onChange={(g) => g.length && setGrade(g)} multiple={false} />
      {q.data && q.data.length === 0 ? <EmptyState icon="stats-chart-outline" title={t('trust.rates.empty')} /> : null}
      {q.data?.map((c, i) => (
        <Card key={i} testID={c.suppressed ? 'rate-hidden' : 'rate-cell'}>
          <View style={styles.row}>
            <AppText variant="bodyStrong" style={styles.flex}>{`${monthLabel(c.month)} · ${regionName(c.region, lang)}`}</AppText>
            <AppText variant="secondary">{c.direction === 'buy' ? t('trust.rates.buy') : t('trust.rates.sell')}</AppText>
          </View>
          {c.suppressed ? (
            <View style={styles.row} accessible accessibilityLabel={`${t('trust.rates.hidden')}. ${t('trust.rates.hiddenNote')}`}>
              <Ionicons name="eye-off-outline" size={20} color={p.textSecondary} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong" color={p.textSecondary}>{t('trust.rates.hidden')}</AppText>
                <AppText variant="secondary">{t('trust.rates.hiddenNote')}</AppText>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.row}>
                <AppText style={styles.flex}>{t('trust.rates.median')}</AppText>
                <AppText variant="title" color={p.value}>{`${formatRate(c.medianPaise / 100)}${api.isSample ? ` ${t('common.sample')}` : ''}`}</AppText>
              </View>
              <AppText variant="secondary">{t('trust.rates.range', { low: formatRate(c.p10Paise / 100), high: formatRate(c.p90Paise / 100) })}</AppText>
              <AppText variant="secondary">{t('trust.rates.sampleSize', { n: c.n, orgs: c.orgs })}</AppText>
            </>
          )}
        </Card>
      ))}
      <AppText variant="secondary">{t('trust.rates.notLive')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.md }, row: { flexDirection: 'row', alignItems: 'center', gap: space.sm }, flex: { flex: 1 } });
