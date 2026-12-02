import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BilingualLabel, Button, Screen } from '@/components/ui';
import { DuesView } from '@/features/dues/DuesView';

export default function DuesTab() {
  const { t } = useTranslation();
  return (
    <Screen topInset={false}>
      <BilingualLabel i18nKey="dues.title" variant="heading" />
      <Button variant="secondary" icon="wallet-outline" label={t('trust.settlements.title')} onPress={() => router.push('/trader/settlements')} testID="open-settlements" />
      <DuesView />
    </Screen>
  );
}
