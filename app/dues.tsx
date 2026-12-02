import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/ui';
import { DuesView } from '@/features/dues/DuesView';
import { useTheme } from '@/theme';

export default function DuesScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('dues.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <DuesView />
    </Screen>
  );
}
