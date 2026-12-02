import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, EmptyState, Screen, SyncBadge } from '@/components/ui';
import { useLedger } from '@/features/ledger/hooks';
import { tDynamic } from '@/i18n/dynamic';
import { space, useTheme } from '@/theme';

export default function CustomersScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const { customers, isLoading } = useLedger();
  return (
    <Screen topInset={false} footer={<Button label={t('customers.add')} onPress={() => router.push('/customers/edit')} testID="customer-add" />}>
      <Stack.Screen options={{ headerShown: true, title: t('customers.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <View style={styles.note}>
        <Ionicons name="lock-closed" size={20} color={p.textSecondary} />
        <AppText variant="secondary" style={styles.flex}>{t('customers.private')}</AppText>
      </View>
      {!isLoading && customers.length === 0 ? <EmptyState icon="people-outline" title={t('customers.empty')} /> : null}
      {customers.map((c) => (
        <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/customers/edit', params: { id: c.id } })}>
          <Card>
            <AppText variant="title">{c.name}</AppText>
            <AppText variant="secondary">{[c.phone, tDynamic(t, `customers.kinds.${c.kind}`)].filter(Boolean).join(' · ')}</AppText>
            <SyncBadge state={c.syncState} />
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ note: { flexDirection: 'row', gap: space.sm, alignItems: 'center' }, flex: { flex: 1 } });
