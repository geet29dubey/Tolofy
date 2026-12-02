import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Card, Checkbox, Screen } from '@/components/ui';
import { saveConsents } from '@/api/onboarding';
import { config } from '@/lib/config';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

const POINTS = ['privacy.p1', 'privacy.p2', 'privacy.p3', 'privacy.p4'] as const;

export default function PrivacyScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const setConsents = useSessionStore((s) => s.setConsents);
  const [accepted, setAccepted] = useState(false);
  const [whatsapp, setWhatsapp] = useState(false); // optional, unticked by default
  const [marketing, setMarketing] = useState(false); // optional, unticked by default
  const [busy, setBusy] = useState(false);

  const agree = async () => {
    const consents = { privacyNoticeAcceptedAt: new Date().toISOString(), whatsappUpdates: whatsapp, marketing };
    setBusy(true);
    try {
      await saveConsents(consents);
    } catch {
      // Stored locally; the sync queue (Phase 2) retries the server write.
    } finally {
      setBusy(false);
    }
    setConsents(consents);
    // With Tolofy Home on, people first choose household or business.
    router.replace(config.FEATURE_HOME ? '/onboarding/account' : '/onboarding/roles');
  };

  return (
    <Screen footer={<Button label={t('privacy.agree')} onPress={agree} disabled={!accepted} loading={busy} testID="agree" />}>
      <BilingualLabel i18nKey="privacy.title" variant="heading" />
      <Card>
        <View style={styles.points}>
          {POINTS.map((k) => (
            <View key={k} style={styles.point}>
              <Ionicons name="shield-checkmark" size={22} color={p.primary} />
              <AppText style={styles.flex}>{t(k)}</AppText>
            </View>
          ))}
        </View>
      </Card>
      <Checkbox testID="consent-privacy" label={t('privacy.accept')} checked={accepted} onChange={setAccepted} />
      <AppText variant="secondary">{t('privacy.optionalNote')}</AppText>
      <Checkbox testID="consent-whatsapp" label={t('privacy.whatsapp')} hint={t('common.optional')} checked={whatsapp} onChange={setWhatsapp} />
      <Checkbox testID="consent-marketing" label={t('privacy.marketing')} hint={t('common.optional')} checked={marketing} onChange={setMarketing} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  points: { gap: space.md },
  point: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
