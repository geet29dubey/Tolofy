import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, EmptyState, LanguageToggle, TextField } from '@/components/ui';
import { getSupabase } from '@/api/supabase';
import { getLocalDb } from '@/db';
import { receiptFromEntry, receiptFromPublic, type PublicReceiptJson, type ReceiptData } from '@/features/receipts/model';
import { ReceiptCard } from '@/features/receipts/ReceiptCard';
import { colors, space } from '@/theme';

/**
 * Public receipt page for the counterparty. No login: the token in the link is
 * the permission. Shows only what is on the receipt.
 */
async function loadReceipt(token: string, lang: 'hi' | 'en'): Promise<{ r: ReceiptData; business: string } | null> {
  const sb = getSupabase();
  if (sb) {
    const { data, error } = await sb.rpc('get_public_receipt', { p_token: token });
    if (error) throw error;
    if (!data) return null;
    const j = data as PublicReceiptJson;
    return { r: receiptFromPublic(j, lang), business: j.business_name };
  }
  // Development without a backend: preview from this device's own ledger.
  const { repo } = await getLocalDb();
  const e = (await repo.listEntries()).find((x) => x.receiptToken === token);
  return e ? { r: receiptFromEntry(e, 'Tolofy (dev preview)'), business: 'Tolofy (dev preview)' } : null;
}

async function acknowledge(token: string, action: 'confirmed' | 'disputed', note: string) {
  const sb = getSupabase();
  if (sb) {
    const { error } = await sb.rpc('acknowledge_receipt', { p_token: token, p_action: action, p_note: note || null });
    if (error) throw error;
    return;
  }
  const { repo } = await getLocalDb();
  await repo.setReceiptStatus(token, action);
}

export default function PublicReceipt() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const q = useQuery({ queryKey: ['public-receipt', token, lang], queryFn: () => loadReceipt(token, lang) });
  const [disputing, setDisputing] = useState(false);
  const [note, setNote] = useState('');
  const ack = useMutation({ mutationFn: (a: 'confirmed' | 'disputed') => acknowledge(token, a, note) });

  const business = q.data?.business ?? '';
  const done = ack.isSuccess ? ack.variables : null;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ headerShown: false, title: t('receipt.title') }} />
      <View style={styles.top}>
        <LanguageToggle onDark={false} />
      </View>
      {q.isLoading ? <AppText align="center">{t('receipt.loading')}</AppText> : null}
      {!q.isLoading && !q.data ? <EmptyState icon="alert-circle-outline" title={t('receipt.notFound')} /> : null}
      {q.data ? (
        <>
          <ReceiptCard r={done ? { ...q.data.r, status: done } : q.data.r} />
          {done ? (
            <AppText variant="title" align="center" testID="ack-done">
              {done === 'confirmed' ? t('receipt.thanksConfirmed') : t('receipt.thanksDisputed', { business })}
            </AppText>
          ) : disputing ? (
            <>
              <TextField label={t('receipt.disputeNote')} value={note} onChangeText={setNote} multiline maxLength={500} testID="dispute-note" />
              <Button variant="danger" label={t('receipt.dispute')} onPress={() => ack.mutate('disputed')} loading={ack.isPending} testID="dispute-send" />
              <Button variant="secondary" label={t('common.cancel')} onPress={() => setDisputing(false)} />
            </>
          ) : (
            <>
              <Button label={t('receipt.confirm')} subLabel={t('receipt.confirm', { lng: lang === 'en' ? 'hi' : 'en' })} onPress={() => ack.mutate('confirmed')} loading={ack.isPending} testID="ack-confirm" />
              <Button variant="secondary" label={t('receipt.dispute')} onPress={() => setDisputing(true)} testID="ack-dispute" />
            </>
          )}
          <AppText variant="secondary" align="center" color={colors.graphite}>{t('receipt.noGuarantee')}</AppText>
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
