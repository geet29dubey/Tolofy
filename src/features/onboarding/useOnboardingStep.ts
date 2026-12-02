import { useSettingsStore } from '@/stores/settings';
import { nextOnboardingStep, useSessionStore } from '@/stores/session';
import { config } from '@/lib/config';
import { stepRoute } from './routes';

export function useNextOnboardingRoute(): string {
  const language = useSettingsStore((s) => s.language);
  const s = useSessionStore();
  return stepRoute[nextOnboardingStep({ ...s, language, featureHome: config.FEATURE_HOME })];
}
