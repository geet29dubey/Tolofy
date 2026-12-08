import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, EmptyState, Screen } from '@/components/ui';
import { CollectorCard } from '@/features/home/CollectorCard';
import { useHomeApi, useHomeMutation, useHouseholdMe } from '@/features/home/hooks';
import { useSessionStore } from '@/stores/session';
import { useTheme } from '@/theme';

/** A collector's invite link. The household links them as preferred collector; Tolofy still assigns by fit. */
export default function CollectorInvite() {
  const { t } = useTranslation();
  const p = useTheme();
  const api = useHomeApi();
  const { token = '' } = useLocalSearchParams<{ token: string }>();
  const userId = useSessionStore((s) => s.userId);
  const preview = useQuery({ queryKey: ['home', 'invite', token], queryFn: () => api.invitePreview(token), retry: false, enabled: !!token });
  const me = useHouseholdMe();
  const redeem = useHomeMutation((a, _: void) => a.redeemInvite(token));
  const name = preview.data?.displayName ?? '';

  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: t('household.invite.title', { name }) }} />
      {preview.isError ? <EmptyState icon="alert-circle-outline" title={t('household.invite.invalid')} /> : null}
      {preview.data ? (
        <Card testID="invite-card">
          <AppText variant="title">{t('household.invite.title', { name })}</AppText>
          <CollectorCard c={preview.data} />
          <AppText>{t('household.invite.body', { name })}</AppText>
          {redeem.isSuccess ? (
            <>
              <AppText variant="bodyStrong" testID="invite-done">{t('household.invite.done', { name })}</AppText>
              <Button label={t('household.request')} onPress={() => router.replace('/household')} />
            </>
          ) : !userId ? (
            <Button label={t('join.signInFirst')} onPress={() => router.replace('/')} testID="invite-sign-in" />
          ) : me.isSuccess && !me.data ? (
            <>
              <AppText variant="secondary">{t('household.invite.setupFirst')}</AppText>
              <Button label={t('common.continue')} onPress={() => router.push('/onboarding/household')} />
            </>
          ) : (
            <Button label={t('household.invite.accept', { name })} loading={redeem.isPending} onPress={() => redeem.mutate()} testID="invite-accept" />
          )}
          {redeem.error ? <AppText variant="bodyStrong" color={p.errorText}>{`⚠ ${redeem.error.message}`}</AppText> : null}
        </Card>
      ) : null}
    </Screen>
  );
}
