import { useEffect, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Screen, TextField } from '@/components/ui';
import { restoreAccount } from '@/api/onboarding';
import { adminApi } from '@/features/admin/api';
import { authErrorText, getAuthService } from '@/features/auth/authService';
import { config } from '@/lib/config';
import { notify } from '@/lib/dialog';
import { stepRoute } from '@/features/onboarding/routes';
import { nextOnboardingStep, useSessionStore } from '@/stores/session';
import { useSettingsStore } from '@/stores/settings';

const RESEND_SECONDS = 30;

export default function OtpScreen() {
  const { t } = useTranslation();
  const { phone = '' } = useLocalSearchParams<{ phone: string }>();
  const signIn = useSessionStore((s) => s.signIn);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);
  const auth = getAuthService();

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const verify = async () => {
    if (!/^\d{6}$/.test(code)) return setError(t('auth.invalidOtp'));
    setBusy(true);
    setError(null);
    try {
      const { userId } = await auth.verifyOtp(phone, code);
      signIn(userId, phone);
      // A number used before: bring back its business or home details instead of asking again.
      try {
        await restoreAccount();
      } catch (e) {
        notify(t('account.restoreFailed', { reason: e instanceof Error ? e.message : String(e) }));
      }
      const next = nextOnboardingStep({ ...useSessionStore.getState(), language: useSettingsStore.getState().language, featureHome: config.FEATURE_HOME });
      // Tolofy staff with no business or home account go straight to the staff tools; they can still set one up from there.
      if (next !== 'done' && next !== 'householdDone' && (await adminApi.isStaff().catch(() => false))) {
        router.replace('/admin');
        return;
      }
      router.replace(stepRoute[next] as Href);
    } catch (e) {
      setError(authErrorText(t, e));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setWait(RESEND_SECONDS);
    try {
      await auth.sendOtp(phone);
    } catch (e) {
      setError(authErrorText(t, e));
    }
  };

  return (
    <Screen footer={<Button label={t('auth.verify')} onPress={verify} loading={busy} testID="verify-otp" />}>
      <BilingualLabel i18nKey="auth.otpTitle" variant="heading" />
      <AppText variant="secondary">{t('auth.otpSentTo', { phone })}</AppText>
      {auth.isDev ? <AppText variant="bodyStrong">{t('auth.devHint')}</AppText> : null}
      <TextField
        testID="otp-input"
        label={t('auth.otpLabel')}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        large
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
        error={error ?? undefined}
      />
      <Button
        variant="secondary"
        label={wait > 0 ? t('auth.resendIn', { seconds: wait }) : t('auth.resend')}
        onPress={resend}
        disabled={wait > 0}
      />
    </Screen>
  );
}
