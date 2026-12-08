import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getSupabase } from '@/api/supabase';
import { AppText, StatusChip } from '@/components/ui';
import { colors, radius, space, useTheme } from '@/theme';
import type { CollectorIdentity } from './types';

/** Short-lived signed link to the collector's photo (private bucket). Small image; skipped when there is none. */
function usePhotoUrl(path: string | null) {
  return useQuery({
    queryKey: ['collector-photo', path],
    enabled: !!path && !!getSupabase(),
    staleTime: 240_000,
    queryFn: async () => (await getSupabase()!.storage.from('collector-photos').createSignedUrl(path!, 300)).data?.signedUrl ?? null,
  });
}

/** Who is coming: photo, name, partner ID, verified badge and record — shown to the household before the visit. */
export function CollectorCard({ c }: { c: CollectorIdentity }) {
  const { t } = useTranslation();
  const p = useTheme();
  const photo = usePhotoUrl(c.photoPath);
  return (
    <View style={[styles.card, { backgroundColor: p.surface }]} testID="collector-card">
      {photo.data ? (
        <Image source={{ uri: photo.data }} style={styles.avatar} accessibilityLabel={c.displayName} />
      ) : (
        <View style={[styles.avatar, { backgroundColor: colors.hara }]}>
          <Ionicons name="person" size={32} color={colors.cream} accessibilityElementsHidden />
        </View>
      )}
      <View style={styles.flex}>
        <AppText variant="title">{c.displayName}</AppText>
        <AppText variant="bodyStrong">{t('household.partnerId', { id: c.partnerId })}</AppText>
        {c.verified.length ? <StatusChip status="verified" icon="shield-checkmark" word={t('household.verifiedDocs')} testID="collector-verified" /> : null}
        <AppText variant="secondary">
          {[c.rating != null ? t('household.rating', { rating: c.rating, n: c.reviews }) : null, t('market.confirmedRecord', { n: c.confirmedReceipts })].filter(Boolean).join(' · ')}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.lg, alignItems: 'center' },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
});
