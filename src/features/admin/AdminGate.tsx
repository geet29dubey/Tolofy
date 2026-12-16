import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Screen } from '@/components/ui';
import { useTheme } from '@/theme';
import { useIsStaff } from './api';

/** Wraps every staff screen: a header, and a plain refusal for anyone who is not on the staff list. */
export function AdminGate({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  const p = useTheme();
  const staff = useIsStaff();
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title, headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      {staff.isLoading ? <ActivityIndicator color={p.primary} /> : staff.data ? children : (
        <AppText testID="admin-not-staff">{t('admin.notStaff')}</AppText>
      )}
    </Screen>
  );
}

export const errText = (e: unknown) => `⚠ ${e instanceof Error ? e.message : String(e)}`;
