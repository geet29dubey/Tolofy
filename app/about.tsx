import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { AppText, Card, Logo, Screen } from '@/components/ui';
import { colors, space, useTheme } from '@/theme';

export default function AboutScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  return (
    <Screen topInset={false}>
      <Stack.Screen options={{ headerShown: true, title: t('about.title'), headerStyle: { backgroundColor: p.header }, headerTintColor: p.onHeader }} />
      <View style={styles.head}>
        <Logo size={96} />
        <AppText variant="title" color={colors.taambaDeep} align="center">{t('common.taglineSecondary')}</AppText>
      </View>
      <Card>
        <AppText>{t('about.body')}</AppText>
      </Card>
      <AppText variant="bodyStrong" align="center">{t('about.venture')}</AppText>
      <AppText variant="secondary" align="center">{t('about.version', { version: Constants.expoConfig?.version ?? '' })}</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({ head: { alignItems: 'center', gap: space.md, paddingVertical: space.xl } });
