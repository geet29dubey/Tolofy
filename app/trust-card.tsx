import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Checkbox, ChoiceRow, Screen, StatusChip } from '@/components/ui';
import { shareReceiptLink } from '@/features/receipts/share';
import { useReputation, useTrustMutation } from '@/features/trust/hooks';
import { ReputationView } from '@/features/trust/ReputationView';
import { VerifyIdCard } from '@/features/trust/VerifyIdCard';
import { formatDate } from '@/lib/format';
import { reputationUrl } from '@/lib/links';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

export default function TrustCardScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'hi';
  const p = useTheme();
  const profile = useSessionStore((s) => s.profile);
  const q = useReputation();
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const [consent, setConsent] = useState(false);
  const [now] = useState(() => Date.now());
  const share = useTrustMutation((api, _: void) => api.shareReputation(180, Number(days)));
  const revoke = useTrustMutation((api, id: string) => api.revokeReputation(id));

  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('trust.card.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <VerifyIdCard />
      <AppText variant="secondary">{t('trust.card.intro')}</AppText>
      {q.data ? <ReputationView c={q.data} title={profile?.name ?? ''} subtitle={profile?.area} /> : null}

      <Card>
        <AppText variant="title">{t('trust.card.share')}</AppText>
        <ChoiceRow options={['7', '30', '90'] as const} value={days} onChange={setDays} label={(d) => `${d} d`} />
        {/* Consent is explicit and per share; nothing is shared by default. */}
        <Checkbox testID="rep-consent" label={t('trust.card.shareConsent', { days })} checked={consent} onChange={setConsent} />
        <Button icon="share-social" label={t('trust.card.share')} disabled={!consent} loading={share.isPending} testID="rep-share"
          onPress={() => share.mutate(undefined, { onSuccess: (token) => { setConsent(false); void shareReceiptLink(t('trust.card.shareText', { business: profile?.name ?? '', link: reputationUrl(token) }), null); } })} />
      </Card>

      {q.data?.shares.length ? <AppText variant="title">{t('trust.card.shares')}</AppText> : null}
      {q.data?.shares.map((s) => {
        const expired = new Date(s.expiresAt).getTime() < now;
        return (
          <Card key={s.id} testID="rep-share-row">
            <AppText variant="secondary" selectable>{reputationUrl(s.token)}</AppText>
            <View style={styles.row}>
              {s.revokedAt ? <StatusChip status="private" word={t('trust.card.revoked')} />
                : expired ? <StatusChip status="private" word={t('trust.card.expired')} />
                : <StatusChip status="verified" word={t('trust.card.active', { date: formatDate(s.expiresAt, lang) })} />}
            </View>
            {!s.revokedAt && !expired ? <Button variant="secondary" label={t('trust.card.revoke')} onPress={() => revoke.mutate(s.id)} testID="rep-revoke" /> : null}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.sm } });
