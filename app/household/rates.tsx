import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AmountText, AppText, Button, Card, Chip, EmptyState, MaterialThumb, Screen, TextField } from '@/components/ui';
import { gradeLabel } from '@/features/catalogue/labels';
import { activeMaterials } from '@/features/catalogue/seed';
import { HomeGate } from '@/features/home/HomeGate';
import { useHouseholdMe, useHouseholdRates } from '@/features/home/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { formatRate } from '@/lib/format';
import { space, useTheme } from '@/theme';

export default function HouseholdRates() {
  return <HomeGate><Inner /></HomeGate>;
}

/**
 * Indicative rates for a household: their Kabadiwala's published rates first, then what
 * collectors nearby actually paid. Never a promise; the rate is agreed at the door.
 */
function Inner() {
  const { t } = useTranslation();
  const p = useTheme();
  const me = useHouseholdMe();
  const q = useHouseholdRates();
  const [search, setSearch] = useState('');
  const [material, setMaterial] = useState<string | null>(null);
  const kabadiwala = me.data?.myKabadiwala?.displayName ?? null;

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (q.data ?? []).filter((r) =>
      (!material || r.materialCode === material) && (!needle || gradeLabel(t, r.gradeCode).toLowerCase().includes(needle) || r.gradeCode.includes(needle)));
  }, [q.data, search, material, t]);

  return (
    <Screen topInset={false} footer={<Button icon="add-circle" label={t('household.rates.book')} onPress={() => router.push('/household/book')} testID="rates-book" />}>
      <Stack.Screen options={{ headerShown: true, title: t('household.rates.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <TextField label={t('household.rates.search')} value={search} onChangeText={setSearch} testID="rates-search" />
      <View style={styles.chips}>
        <Chip label={t('household.rates.all')} selected={material === null} onPress={() => setMaterial(null)} testID="rates-all" />
        {activeMaterials().map((m) => (
          <Chip key={m.id} label={tDynamic(t, m.labelKey)} selected={material === m.id} onPress={() => setMaterial(m.id)} testID={`rates-${m.id}`} />
        ))}
      </View>
      <Card>
        <AppText variant="secondary">{t('household.rates.note')}</AppText>
        <AppText variant="bodyStrong">{kabadiwala ? t('household.rates.fromKabadiwala', { name: kabadiwala }) : t('household.rates.noKabadiwala')}</AppText>
      </Card>

      {!q.isLoading && rows.length === 0 ? <EmptyState icon="search-outline" title={t('household.rates.none')} /> : null}
      {rows.map((r) => (
        <Card key={r.gradeCode} testID={`rate-${r.gradeCode}`}>
          <View style={styles.row}>
            <MaterialThumb code={r.gradeCode} size={64} />
            <View style={styles.flex}>
              <AppText variant="title">{gradeLabel(t, r.gradeCode)}</AppText>
              <AppText variant="secondary">{tDynamic(t, `materials.${r.materialCode}`)}</AppText>
            </View>
            {r.kabadiwalaRatePaise != null ? (
              <View style={styles.right}>
                <AmountText value={r.kabadiwalaRatePaise / 100} perKg size="md" sample={!!r.sample} sampleLabel={t('common.sample')} />
                <AppText variant="secondary">{t('household.rates.kabadiwala')}</AppText>
              </View>
            ) : null}
          </View>
          <AppText variant={r.local ? 'bodyStrong' : 'secondary'}>
            {r.local
              ? t('household.rates.nearYou', { low: formatRate(r.local.lowPaise / 100), high: formatRate(r.local.highPaise / 100) })
              : t('household.rates.noData')}
            {r.local && r.sample ? ` ${t('common.sample')}` : ''}
          </AppText>
        </Card>
      ))}
      {rows.some((r) => r.local) ? <AppText variant="secondary">{t('household.rates.nearYouNote')}</AppText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end' },
});
