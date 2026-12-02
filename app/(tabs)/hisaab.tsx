import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
  // Rendering is capped so very long ledgers stay fast on 2 GB phones; older entries remain in exports.
  const shown = entries.filter((e) => filter === 'all' || e.direction === filter).slice(0, 200);

  return (
    <Screen
      topInset={false}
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
      <View style={styles.titleRow}>
        <BilingualLabel i18nKey="tabs.hisaab" variant="heading" />
        <View style={styles.speak}>
          <Button variant="secondary" icon="mic" label={t('voice.open')} onPress={() => router.push('/ledger/voice')} testID="open-voice" />
        </View>
      </View>
      <SyncStatus />
      <ChoiceRow options={['all', 'buy', 'sell'] as const} value={filter} onChange={setFilter} label={(f) => t(`ledger.${f}`)} testIDPrefix="filter" />
      {!isLoading && shown.length === 0 ? (
        <EmptyState icon="book-outline" title={t('ledger.empty')} body={t('ledger.emptyBody')} />
      ) : (
        <View style={styles.list}>
          {shown.map((e) => (
            <EntryRow key={e.id} e={e} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', gap: space.md },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  speak: { minWidth: 120 },
  flex: { flex: 1 },
  list: { gap: space.sm },
});
