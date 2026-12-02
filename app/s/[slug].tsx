import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, EmptyState, LanguageToggle } from '@/components/ui';
import { getSupabase } from '@/api/supabase';
import { getLocalDb } from '@/db';
import { fromPublicJson, previewOf, type PublicStorefront, type PublicStorefrontJson } from '@/features/storefront/model';
import { StorefrontView } from '@/features/storefront/StorefrontView';
import { colors, space } from '@/theme';

const MY_KABADIWALA_KEY = 'tolofy.myKabadiwala';

async function loadStorefront(slug: string, lang: 'hi' | 'en'): Promise<PublicStorefront | null> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.rpc('get_public_storefront', { p_slug: slug });
    if (error) throw error;
    return data ? fromPublicJson(data as PublicStorefrontJson, lang) : null;
  }
  // Development without a backend: preview this device's own storefront.
  const sf = await (await getLocalDb()).repo.getStorefront();
  return sf && sf.slug === slug && sf.published ? { ...previewOf(sf, null), sample: true } : null;
}

/** Public storefront opened from the QR code. No login, no fee. */
export default function PublicStorefrontPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const { slug = '' } = useLocalSearchParams<{ slug: string }>();
  const q = useQuery({ queryKey: ['public-storefront', slug, lang], queryFn: () => loadStorefront(slug, lang) });
  const [savedAs, setSavedAs] = useState(false);

  const saveKabadiwala = () => {
    // Kept on this phone only; Tolofy Home accounts (Chapter II) will sync it.
    try {
      globalThis.localStorage?.setItem(MY_KABADIWALA_KEY, JSON.stringify({ slug, name: q.data?.displayName, savedAt: new Date().toISOString() }));
    } catch {
      // Storage can be blocked (private mode); the button still confirms for this visit.
    }
    setSavedAs(true);
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ headerShown: false, title: q.data?.displayName ?? 'Tolofy' }} />
      <View style={styles.top}>
        <LanguageToggle onDark={false} />
      </View>
      {!q.isLoading && !q.data ? <EmptyState icon="storefront-outline" title={t('storefront.notFound')} /> : null}
      {q.data ? (
        <>
          <StorefrontView s={q.data} />
          {savedAs ? (
            <AppText variant="bodyStrong" align="center" testID="kabadiwala-saved">{t('storefront.savedKabadiwala')}</AppText>
          ) : (
            <Button variant="secondary" icon="bookmark" label={t('storefront.saveKabadiwala')} onPress={saveKabadiwala} testID="save-kabadiwala" />
          )}
          <AppText variant="secondary" align="center" color={colors.graphite}>{t('storefront.noFee')}</AppText>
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
