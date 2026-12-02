import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { AppText, BilingualLabel, Button, Card, Screen } from '@/components/ui';
import { BUSINESS_ROLES, type BusinessRole } from '@/features/access/roles';
import { useSessionStore } from '@/stores/session';
import { space, useTheme } from '@/theme';

const icons: Record<BusinessRole, keyof typeof Ionicons.glyphMap> = {
  collector: 'bicycle',
  aggregator: 'cube',
  trader: 'swap-horizontal',
  wholesale_buyer: 'business',
  recycler: 'construct',
  generator: 'storefront',
  service_provider: 'car',
};

export default function RolesScreen() {
  const { t } = useTranslation();
  const p = useTheme();
  const saved = useSessionStore((s) => s.roles);
  const setRoles = useSessionStore((s) => s.setRoles);
  const [selected, setSelected] = useState<BusinessRole[]>(saved);

  const toggle = (r: BusinessRole) =>
    setSelected((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  return (
    <Screen
      footer={
        <Button
          label={t('common.continue')}
          disabled={selected.length === 0}
          onPress={() => {
            setRoles(selected);
            router.replace('/onboarding/profile');
          }}
          testID="roles-continue"
        />
      }
    >
      <BilingualLabel i18nKey="roles.title" variant="heading" />
      <AppText variant="secondary">{t('roles.subtitle')}</AppText>
      <View style={styles.grid}>
        {BUSINESS_ROLES.map((r) => {
          const on = selected.includes(r);
          return (
            <Card key={r} testID={`role-${r}`} selected={on} onPress={() => toggle(r)} accessibilityLabel={`${t(`roles.${r}`)}. ${t(`roles.${r}Desc`)}`} style={styles.card}>
              <View style={styles.row}>
                <Ionicons name={icons[r]} size={36} color={p.primary} />
                <View style={styles.flex}>
                  <AppText variant="title">{t(`roles.${r}`)}</AppText>
                  <AppText variant="secondary">{t(`roles.${r}Desc`)}</AppText>
                </View>
                <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={p.primary} />
              </View>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { gap: space.md },
  card: { paddingVertical: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
});
