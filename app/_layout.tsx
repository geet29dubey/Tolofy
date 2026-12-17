import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { DMSans_400Regular, DMSans_500Medium } from '@expo-google-fonts/dm-sans';
import { Hind_500Medium, Hind_600SemiBold } from '@expo-google-fonts/hind';
import { TabBusyNotice } from '@/components/TabBusyNotice';
import i18n from '@/i18n';
import { useSettingsStore } from '@/stores/settings';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 60_000, networkMode: 'offlineFirst' } },
});

function useStoresHydrated(): boolean {
  const [hydrated, setHydrated] = useState(
    () => useSettingsStore.persist.hasHydrated() && useSessionStore.persist.hasHydrated(),
  );
  useEffect(() => {
    const check = () =>
      setHydrated(useSettingsStore.persist.hasHydrated() && useSessionStore.persist.hasHydrated());
    const a = useSettingsStore.persist.onFinishHydration(check);
    const b = useSessionStore.persist.onFinishHydration(check);
    check();
    return () => {
      a();
      b();
    };
  }, []);
  return hydrated;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Outfit_600SemiBold,
    Outfit_700Bold,
    DMSans_400Regular,
    DMSans_500Medium,
    Hind_500Medium,
    Hind_600SemiBold,
  });
  const hydrated = useStoresHydrated();
  const language = useSettingsStore((s) => s.language);
  const palette = useTheme();

  useEffect(() => {
    if (language && i18n.language !== language) void i18n.changeLanguage(language);
  }, [language]);

  const ready = (fontsLoaded || !!fontError) && hydrated;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={palette.mode === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.background } }} />
        <TabBusyNotice />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
