import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, EmptyState, LanguageToggle } from '@/components/ui';
import { useTrustApi } from '@/features/trust/hooks';
import { ReputationView } from '@/features/trust/ReputationView';
import { formatDate } from '@/lib/format';
import { colors, space } from '@/theme';

/** A trust card someone chose to share. Frozen at the moment of sharing; stops working when revoked or expired. */
export default function SharedReputationPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const api = useTrustApi();
  const q = useQuery({ queryKey: ['shared-rep', token], queryFn: () => api.sharedReputation(token) });
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ headerShown: false, title: t('trust.card.publicTitle') }} />
      <View style={styles.top}><LanguageToggle onDark={false} /></View>
      {!q.isLoading && !q.data ? <EmptyState icon="lock-closed-outline" title={t('trust.card.notFound')} /> : null}
      {q.data ? (
        <>
          <ReputationView c={q.data} title={`${q.data.businessName}${q.data.sample ? ` ${t('common.sample')}` : ''}`} subtitle={q.data.area} />
          <AppText variant="secondary" align="center" color={colors.graphite}>{t('trust.card.sharedOn', { date: formatDate(q.data.sharedAt, lang) })}</AppText>
          <AppText variant="secondary" align="center" color={colors.graphite}>{t('receipt.poweredBy')}</AppText>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.cream },
  content: { padding: space.lg, gap: space.md, maxWidth: 520, width: '100%', alignSelf: 'center' },
  top: { alignItems: 'flex-end' },
});
