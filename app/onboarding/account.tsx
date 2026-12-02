import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Card, Screen } from '@/components/ui';
import { HomeGate } from '@/features/home/HomeGate';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

export default function AccountType() {
  const { t } = useTranslation();
  const p = useTheme();
  const setAccountType = useSessionStore((s) => s.setAccountType);
  const pick = (type: 'household' | 'business') => {
    setAccountType(type);
    router.replace(type === 'household' ? '/onboarding/household' : '/onboarding/roles');
  };
  return (
    <HomeGate>
      <Screen>
        <BilingualLabel i18nKey="account.title" variant="heading" />
        {(['household', 'business'] as const).map((type) => (
          <Card key={type} onPress={() => pick(type)} testID={`account-${type}`} accessibilityLabel={t(`account.${type}`)}>
            <View style={styles.row}>
              <Ionicons name={type === 'household' ? 'home' : 'storefront'} size={40} color={p.primary} />
              <View style={styles.flex}>
                <AppText variant="title">{t(`account.${type}`)}</AppText>
                <AppText variant="secondary">{t(`account.${type}Desc`)}</AppText>
              </View>
            </View>
          </Card>
        ))}
      </Screen>
    </HomeGate>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.md }, flex: { flex: 1 } });
