import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { BusinessRole, ModuleKey } from '@/features/access/roles';
import { persistStorage } from './storage';

export interface Consents {
  privacyNoticeAcceptedAt: string | null;
  whatsappUpdates: boolean; // optional, separate
  marketing: boolean; // optional, separate
}

export interface BusinessProfile {
  name: string;
  pincode: string;
  area: string;
  materialIds: string[];
  photoUri?: string;
}

interface SessionState {
  userId: string | null;
  phone: string | null;
  consents: Consents;
  roles: BusinessRole[];
  profile: BusinessProfile | null;
  /** Mirrors module_entitlements from the server; collector is always present. */
  entitlements: ModuleKey[];
  introSeen: boolean;
  signIn: (userId: string, phone: string) => void;
  signOut: () => void;
  setConsents: (c: Consents) => void;
  setRoles: (r: BusinessRole[]) => void;
  setProfile: (p: BusinessProfile) => void;
  setEntitlements: (e: ModuleKey[]) => void;
  markIntroSeen: () => void;
}

const initial = {
  userId: null,
  phone: null,
  consents: { privacyNoticeAcceptedAt: null, whatsappUpdates: false, marketing: false },
  roles: [] as BusinessRole[],
  profile: null,
  entitlements: ['collector', 'market'] as ModuleKey[],
  introSeen: false,
};

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      ...initial,
      signIn: (userId, phone) => set({ userId, phone }),
      signOut: () => set({ ...initial }),
      setConsents: (consents) => set({ consents }),
      setRoles: (roles) => set({ roles }),
      setProfile: (profile) => set({ profile }),
      setEntitlements: (entitlements) =>
        set({ entitlements: Array.from(new Set<ModuleKey>(['collector', 'market', ...entitlements])) }),
      markIntroSeen: () => set({ introSeen: true }),
    }),
    { name: 'tolofy.session', storage: persistStorage },
  ),
);

export type OnboardingStep = 'language' | 'phone' | 'privacy' | 'roles' | 'profile' | 'intro' | 'done';

/** Pure function so the gate logic can be unit-tested. */
export function nextOnboardingStep(s: {
  language: string | null;
  userId: string | null;
  consents: Consents;
  roles: readonly string[];
  profile: BusinessProfile | null;
  introSeen: boolean;
}): OnboardingStep {
  if (!s.language) return 'language';
  if (!s.userId) return 'phone';
  if (!s.consents.privacyNoticeAcceptedAt) return 'privacy';
  if (s.roles.length === 0) return 'roles';
  if (!s.profile) return 'profile';
  if (!s.introSeen) return 'intro';
  return 'done';
}
