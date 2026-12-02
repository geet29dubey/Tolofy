import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Card, Screen } from '@/components/ui';
import { useSessionStore } from '@/stores/session';
import { space } from '@/theme';

export default function ProfileTab() {
  const { t } = useTranslation();
  const { profile, roles, phone, entitlements } = useSessionStore();
  const trading = roles.some((r) => ['aggregator', 'trader', 'wholesale_buyer', 'recycler'].includes(r));
  const hasTrader = entitlements.includes('trader') || entitlements.includes('trader_plus');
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
      {trading && !hasTrader ? (
        <Card testID="upgrade-card">
          <AppText variant="title">{t('trader.upgradeTitle')}</AppText>
          <AppText>{t('trader.upgradePitch')}</AppText>
          <Button label={t('trader.seePlans')} onPress={() => router.push('/subscription')} testID="see-plans" />
        </Card>
      ) : null}
      {trading ? <Button variant="secondary" icon="card-outline" label={t('settings.plan')} onPress={() => router.push('/subscription')} testID="open-plan" /> : null}
      {entitlements.includes('trader_plus') ? <Button variant="secondary" icon="people-outline" label={t('settings.team')} onPress={() => router.push('/team')} testID="open-team" /> : null}
      <Button variant="secondary" icon="qr-code" label={t('settings.storefront')} onPress={() => router.push('/storefront')} testID="open-storefront" />
      <Button variant="secondary" icon="ribbon-outline" label={t('settings.trustCard')} onPress={() => router.push('/trust-card')} testID="open-trust-card" />
      <Button variant="secondary" icon="chatbubbles-outline" label={t('settings.disputes')} onPress={() => router.push('/disputes')} testID="open-disputes" />
      <Button variant="secondary" label={t('settings.customers')} onPress={() => router.push('/customers')} testID="open-customers" />
      <Button variant="secondary" label={t('settings.dues')} onPress={() => router.push('/dues')} testID="open-dues" />
      <Button variant="secondary" label={t('settings.title')} onPress={() => router.push('/settings')} testID="open-settings" />
      <Button variant="secondary" label={t('settings.about')} onPress={() => router.push('/about')} testID="open-about" />
    </Screen>
  );
}

const styles = StyleSheet.create({ gap: { gap: space.xs } });
