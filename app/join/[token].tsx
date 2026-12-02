import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, EmptyState, Screen } from '@/components/ui';
import { getSupabase } from '@/api/supabase';
import { useSessionStore } from '@/stores/session';

/** Opened from a team invite link. The server checks the signed-in phone matches the invite. */
export default function JoinTeam() {
  const { t } = useTranslation();
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const userId = useSessionStore((s) => s.userId);
  const sb = getSupabase();
  const join = useQuery({
    queryKey: ['join', token],
    enabled: !!userId && !!sb,
    retry: false,
    queryFn: async () => {
      const { error } = await sb!.rpc('accept_invite', { p_token: token });
      if (error) throw error;
      return true;
    },
  });

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('join.title') }} />
      {!userId ? <EmptyState icon="log-in-outline" title={t('join.signInFirst')} action={<Button label={t('common.continue')} onPress={() => router.replace('/')} />} /> : null}
      {userId && !sb ? <EmptyState icon="cloud-offline-outline" title={t('join.devOnly')} /> : null}
      {join.isLoading ? <AppText align="center">{t('join.joining')}</AppText> : null}
      {join.isSuccess ? <EmptyState icon="people" title={t('join.joined')} action={<Button label={t('tabs.home')} onPress={() => router.replace('/home')} />} /> : null}
      {join.isError ? <EmptyState icon="alert-circle-outline" title={t('join.failed')} /> : null}
    </Screen>
  );
}
