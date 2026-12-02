import { useEffect } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '@/components/ui';
import { visibleTabs, type TabKey } from '@/features/access/tabs';
import { useBackgroundSync } from '@/features/ledger/hooks';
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

  // Guard: an unfinished onboarding always resumes where it stopped.
  useEffect(() => {
    if (next !== '/home') router.replace('/');
  }, [next]);

  return (
    <Tabs
      screenOptions={{
        header: () => <AppHeader />,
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
            tabBarButtonTestID: `tab-${key}`,
          }}
        />
      ))}
    </Tabs>
  );
}
