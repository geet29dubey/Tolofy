import { useEffect } from 'react';
import { Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/components/ui';
import { visibleTabs, type TabKey } from '@/features/access/tabs';
import { useBackgroundSync } from '@/features/ledger/hooks';
import { useSubscription } from '@/features/trader/hooks';
import { registerForPush, syncNotificationPrefs } from '@/features/notifications/push';
import { useNextOnboardingRoute } from '@/features/onboarding/useOnboardingStep';
import { useSessionStore } from '@/stores/session';
import { fonts, useTheme } from '@/theme';

const ICONS: Record<TabKey, keyof typeof Ionicons.glyphMap> = {
  home: 'home',
  hisaab: 'book',
  stock: 'cube',
  market: 'storefront',
  pools: 'git-merge',
  reconcile: 'scale',
  dues: 'wallet',
  reports: 'bar-chart',
  profile: 'person-circle',
};
const ORDER: TabKey[] = ['home', 'hisaab', 'stock', 'market', 'pools', 'reconcile', 'dues', 'reports', 'profile'];

export default function TabsLayout() {
  const { t } = useTranslation();
  const p = useTheme();
  const roles = useSessionStore((s) => s.roles);
  const entitlements = useSessionStore((s) => s.entitlements);
  const next = useNextOnboardingRoute();
  const visible = new Set(visibleTabs({ roles, entitlements }));
  useBackgroundSync();
  // Trading businesses refresh entitlements from the server so tabs follow the real plan.
  const trading = roles.some((r) => r === 'aggregator' || r === 'trader' || r === 'wholesale_buyer' || r === 'recycler');
  useSubscription(trading);
  // Register this phone for push once signed in; failures never block the app.
  useEffect(() => {
    void registerForPush().then((r) => (r === 'registered' ? syncNotificationPrefs() : undefined)).catch(() => undefined);
  }, []);

  // Guard: an unfinished onboarding always resumes where it stopped.
  useEffect(() => {
    if (next !== '/home') router.replace('/');
  }, [next]);

  return (
    <Tabs
      screenOptions={{
        header: () => <AppHeader showProfile={!visible.has('profile')} />,
        tabBarActiveTintColor: p.mode === 'dark' ? p.text : p.primary,
        tabBarInactiveTintColor: p.textSecondary,
        tabBarStyle: { backgroundColor: p.background, borderTopColor: p.surface, minHeight: 64, paddingBottom: 6 },
        tabBarLabelStyle: { fontFamily: fonts.bodyMedium, fontSize: 12 },
        sceneStyle: { backgroundColor: p.background },
      }}
    >
      {ORDER.map((key) => (
        <Tabs.Screen
          key={key}
          name={key}
          options={{
            title: t(`tabs.${key}`),
            href: visible.has(key) ? undefined : null,
            tabBarIcon: ({ color, size }) => <Ionicons name={ICONS[key]} color={typeof color === 'string' ? color : undefined} size={size} />,
            // Shrinks long labels to fit rather than cutting them off.
            tabBarLabel: ({ color }) => (
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} allowFontScaling={false}
                style={{ color: typeof color === 'string' ? color : undefined, fontFamily: fonts.bodyMedium, fontSize: visible.size > 6 ? 10 : 12 }}>
                {t(`tabs.${key}`)}
              </Text>
            ),
            tabBarButtonTestID: `tab-${key}`,
          }}
        />
      ))}
    </Tabs>
  );
}
