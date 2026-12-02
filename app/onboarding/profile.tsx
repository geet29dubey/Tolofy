import { useState } from 'react';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { randomUUID } from 'expo-crypto';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, MaterialPicker, Screen, TextField } from '@/components/ui';
import { completeOnboarding } from '@/api/onboarding';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  pincode: z.string().regex(/^[1-9]\d{5}$/),
  area: z.string().trim().min(2).max(80),
  materialIds: z.array(z.string()).min(1),
});
type Form = z.infer<typeof schema>;

export default function ProfileScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const roles = useSessionStore((s) => s.roles);
  const setProfile = useSessionStore((s) => s.setProfile);
  // One key per screen visit: retries after a network failure cannot create two organisations.
  const [idemKey] = useState(() => randomUUID());
  const { control, handleSubmit, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', pincode: '', area: '', materialIds: [] },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await completeOnboarding(values, roles, idemKey);
    } catch {
      // Kept locally; Phase 2 sync queue replays with the same idempotency key.
    }
    setProfile(values);
    router.replace('/onboarding/intro');
  });

  return (
    <Screen footer={<Button label={t('common.save')} onPress={onSubmit} loading={formState.isSubmitting} testID="profile-save" />}>
      <BilingualLabel i18nKey="profile.title" variant="heading" />
      <Controller control={control} name="name" render={({ field, fieldState }) => (
        <TextField testID="profile-name" label={t('profile.name')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} autoCapitalize="words" error={fieldState.error ? t('profile.nameError') : undefined} />
      )} />
      <Controller control={control} name="pincode" render={({ field, fieldState }) => (
        <TextField testID="profile-pincode" label={t('profile.pincode')} value={field.value} onChangeText={(v) => field.onChange(v.replace(/\D/g, ''))} onBlur={field.onBlur} keyboardType="number-pad" maxLength={6} error={fieldState.error ? t('profile.pincodeError') : undefined} />
      )} />
      <Controller control={control} name="area" render={({ field, fieldState }) => (
        <TextField testID="profile-area" label={t('profile.area')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error ? t('profile.areaError') : undefined} />
      )} />
      <Controller control={control} name="materialIds" render={({ field, fieldState }) => (
        <>
          <AppText variant="title">{t('profile.materials')}</AppText>
          <MaterialPicker selected={field.value} onChange={field.onChange} />
          {fieldState.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${t('profile.materialsError')}`}</AppText> : null}
        </>
      )} />
    </Screen>
  );
}
