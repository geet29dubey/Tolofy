import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Screen, TextField } from '@/components/ui';
import { AuthError, getAuthService } from '@/features/auth/authService';
import { useSessionStore } from '@/stores/session';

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
      router.replace('/onboarding/privacy');
    } catch (e) {
      setError(e instanceof AuthError && e.code === 'invalid_otp' ? t('auth.invalidOtp') : t('auth.networkError'));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setWait(RESEND_SECONDS);
    try {
      await auth.sendOtp(phone);
    } catch {
      setError(t('auth.networkError'));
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
