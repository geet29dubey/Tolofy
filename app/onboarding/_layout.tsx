import { useEffect, useRef } from 'react';
import { router, Stack, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { restoreAccount } from '@/api/onboarding';
import { getSupabase } from '@/api/supabase';
import { stepRoute } from '@/features/onboarding/routes';
import { config } from '@/lib/config';
import { notify } from '@/lib/dialog';
import { nextOnboardingStep, useSessionStore } from '@/stores/session';
import { useSettingsStore } from '@/stores/settings';
import { useTheme } from '@/theme';

export default function OnboardingLayout() {
  const p = useTheme();
  useRestoreSignedInAccount();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: p.background } }} />;
}

/**
 * Someone signed in but still in setup (an older build, a reload mid-setup, or the check after the code failed):
 * ask the server once more what this number already has, and skip ahead if it is there.
 */
function useRestoreSignedInAccount() {
  const { t } = useTranslation();
  const userId = useSessionStore((s) => s.userId);
  const orgId = useSessionStore((s) => s.orgId);
  const householdReady = useSessionStore((s) => s.householdReady);
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (!userId || orgId || householdReady || !getSupabase() || tried.current === userId) return;
    tried.current = userId;
    restoreAccount()
      .then((found) => {
        if (found === 'none' || found === 'skipped') return;
        const next = nextOnboardingStep({ ...useSessionStore.getState(), language: useSettingsStore.getState().language, featureHome: config.FEATURE_HOME });
        router.replace(stepRoute[next] as Href);
      })
      .catch((e: unknown) => notify(t('account.restoreFailed', { reason: e instanceof Error ? e.message : String(e) })));
  }, [userId, orgId, householdReady, t]);
}
