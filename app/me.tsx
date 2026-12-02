import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme';
import ProfileTab from './(tabs)/profile';

/** Profile as a regular screen, used when the tab bar is full (Trader) and Profile lives in the header. */
export default function MeScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('tabs.profile'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <ProfileTab />
    </>
  );
}
