import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Card, Screen } from '@/components/ui';
import { useSessionStore } from '@/stores/session';
import { space } from '@/theme';

export default function ProfileTab() {
  const { t } = useTranslation();
  const { profile, roles, phone } = useSessionStore();
  return (
    <Screen topInset={false}>
      <BilingualLabel i18nKey="tabs.profile" variant="heading" />
      <Card>
        <View style={styles.gap}>
          <AppText variant="title">{profile?.name}</AppText>
          <AppText variant="secondary">{`${profile?.area ?? ''} · ${profile?.pincode ?? ''}`}</AppText>
          <AppText variant="secondary">{phone}</AppText>
          <AppText>{roles.map((r) => t(`roles.${r}`)).join(' · ')}</AppText>
        </View>
      </Card>
      <Button variant="secondary" icon="qr-code" label={t('settings.storefront')} onPress={() => router.push('/storefront')} testID="open-storefront" />
      <Button variant="secondary" label={t('settings.customers')} onPress={() => router.push('/customers')} testID="open-customers" />
      <Button variant="secondary" label={t('settings.dues')} onPress={() => router.push('/dues')} testID="open-dues" />
      <Button variant="secondary" label={t('settings.title')} onPress={() => router.push('/settings')} testID="open-settings" />
      <Button variant="secondary" label={t('settings.about')} onPress={() => router.push('/about')} testID="open-about" />
    </Screen>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.xs } });
