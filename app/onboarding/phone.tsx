import { useState } from 'react';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Screen, TextField } from '@/components/ui';
import { normaliseIndianMobile } from '@/lib/format';
import { AuthError, getAuthService } from '@/features/auth/authService';

const schema = z.object({
  phone: z.string().refine((v) => normaliseIndianMobile(v) !== null, { message: 'auth.invalidPhone' }),
});
type Form = z.infer<typeof schema>;

export default function PhoneScreen() {
  const { t } = useTranslation();
  const [serverError, setServerError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { phone: '' } });

  const onSubmit = handleSubmit(async ({ phone }) => {
    setServerError(null);
    const e164 = normaliseIndianMobile(phone);
    if (!e164) return;
    try {
      await getAuthService().sendOtp(e164);
      router.push({ pathname: '/onboarding/otp', params: { phone: e164 } });
    } catch (e) {
      setServerError(e instanceof AuthError && e.code === 'invalid_otp' ? t('auth.invalidOtp') : t('auth.networkError'));
    }
  });

  return (
    <Screen
      footer={
        <Button label={t('auth.sendOtp')} onPress={onSubmit} loading={formState.isSubmitting} testID="send-otp" />
      }
    >
      <BilingualLabel i18nKey="auth.phoneTitle" variant="heading" />
      <AppText variant="secondary">{t('auth.phoneHint')}</AppText>
      <Controller
        control={control}
        name="phone"
        render={({ field, fieldState }) => (
          <TextField
            testID="phone-input"
            label={t('auth.phoneLabel')}
            prefix="+91"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={14}
            large
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error ? t('auth.invalidPhone') : (serverError ?? undefined)}
          />
        )}
      />
    </Screen>
  );
}
