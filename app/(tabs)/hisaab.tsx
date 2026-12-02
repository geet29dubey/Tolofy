import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BilingualLabel, Button, ChoiceRow, EmptyState, Screen } from '@/components/ui';
import { EntryRow } from '@/features/ledger/EntryRow';
import { useLedger } from '@/features/ledger/hooks';
import { SyncStatus } from '@/features/ledger/SyncStatus';
import { space } from '@/theme';

type Filter = 'all' | 'buy' | 'sell';

export default function HisaabTab() {
  const { t, i18n } = useTranslation();
  const other = i18n.language === 'en' ? 'hi' : 'en'; // buttons show both languages
  const { entries, isLoading } = useLedger();
  const [filter, setFilter] = useState<Filter>('all');
  const shown = filter === 'all' ? entries : entries.filter((e) => e.direction === filter);

  return (
    <Screen
      topInset={false}
      scroll={false}
      footer={
        <View style={styles.footer}>
          <View style={styles.flex}>
            <Button label={t('ledger.buy')} subLabel={t('ledger.buy', { lng: other })}
              onPress={() => router.push({ pathname: '/ledger/new', params: { direction: 'buy' } })} testID="new-buy" />
          </View>
          <View style={styles.flex}>
            <Button label={t('ledger.sell')} subLabel={t('ledger.sell', { lng: other })}
              onPress={() => router.push({ pathname: '/ledger/new', params: { direction: 'sell' } })} testID="new-sell" />
          </View>
        </View>
      }
    >
      {/* Virtualised: only rows on screen are rendered, so long ledgers stay smooth on 2–3 GB phones. */}
      <FlatList
        style={styles.flex}
        data={shown}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <EntryRow e={item} />}
        ItemSeparatorComponent={Separator}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <BilingualLabel i18nKey="tabs.hisaab" variant="heading" />
              <View style={styles.speak}>
                <Button variant="secondary" icon="mic" label={t('voice.open')} onPress={() => router.push('/ledger/voice')} testID="open-voice" />
              </View>
            </View>
            <SyncStatus />
            <ChoiceRow options={['all', 'buy', 'sell'] as const} value={filter} onChange={setFilter} label={(f) => t(`ledger.${f}`)} testIDPrefix="filter" />
          </View>
        }
        ListEmptyComponent={!isLoading ? <EmptyState icon="book-outline" title={t('ledger.empty')} body={t('ledger.emptyBody')} /> : undefined}
      />
    </Screen>
  );
}

const Separator = () => <View style={{ height: space.sm }} />;

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1 },
  header: { gap: space.lg, marginBottom: space.lg },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  speak: { minWidth: 120 },
});
