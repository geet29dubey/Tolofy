import { randomUUID } from 'expo-crypto';
import { getSupabase } from './supabase';
import { useSessionStore, type Consents, type BusinessProfile } from '@/stores/session';
import type { BusinessRole } from '@/features/access/roles';

/**
 * Records consents. Each consent is its own row with a timestamp and notice
 * version, so withdrawing one never touches the others.
 */
export async function saveConsents(c: Consents, noticeVersion = '2026-12-v1'): Promise<void> {
  const sb = getSupabase();
  if (!sb) return; // dev mode: kept locally only
  const { error } = await sb.rpc('record_consents', {
    p_notice_version: noticeVersion,
    p_privacy_notice: c.privacyNoticeAcceptedAt !== null,
    p_whatsapp_updates: c.whatsappUpdates,
    p_marketing: c.marketing,
  });
  if (error) throw error;
}

/**
 * Creates the organisation, owner membership, business roles and material
 * capabilities in one transaction on the server (see complete_onboarding()).
 */
export async function completeOnboarding(
  profile: BusinessProfile,
  roles: BusinessRole[],
  idempotencyKey: string,
): Promise<{ orgId: string } | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc('complete_onboarding', {
    p_idempotency_key: idempotencyKey,
    p_name: profile.name,
    p_pincode: profile.pincode,
    p_area: profile.area,
    p_roles: roles,
    p_grade_codes: profile.materialIds,
  });
  if (error) throw error;
  return { orgId: data as string };
}

/**
 * Makes sure the signed-in business exists on the server. Onboarding keeps going
 * offline, so the organisation may not have been created yet (or the user set up
 * the app before Supabase was connected). Uses the same idempotency key every time,
 * so it can never create two organisations.
 *
 * Returns 'created' when it had to create the organisation just now.
 */
export async function ensureServerOrg(): Promise<'ok' | 'created' | 'skipped'> {
  const sb = getSupabase();
  const s = useSessionStore.getState();
  if (!sb || !s.userId || !s.profile || s.roles.length === 0 || s.accountType === 'household') return 'skipped';
  if (s.orgId) return 'ok';

  const { data: existing, error } = await sb.rpc('current_org');
  if (error) throw error;
  if (existing) {
    s.setOrgId(existing as string);
    return 'ok';
  }
  let key = s.onboardingKey;
  if (!key) {
    key = randomUUID();
    s.setOnboardingKey(key);
  }
  const r = await completeOnboarding(s.profile, s.roles, key);
  if (r) s.setOrgId(r.orgId);
  return 'created';
}
