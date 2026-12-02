import type { OnboardingStep } from '@/stores/session';

export const stepRoute: Record<OnboardingStep, string> = {
  language: '/onboarding/language',
  phone: '/onboarding/phone',
  privacy: '/onboarding/privacy',
  account: '/onboarding/account',
  household: '/onboarding/household',
  roles: '/onboarding/roles',
  profile: '/onboarding/profile',
  intro: '/onboarding/intro',
  done: '/home',
  householdDone: '/household',
};
