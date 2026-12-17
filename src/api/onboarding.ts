import { randomUUID } from 'expo-crypto';
import { getSupabase } from './supabase';
import { useSessionStore, type Consents, type BusinessProfile } from '@/stores/session';
import type { BusinessRole, ModuleKey } from '@/features/access/roles';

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

interface AccountRow {
  consents: { privacy_notice_at: string | null; whatsapp_updates: boolean; marketing: boolean } | null;
  business: { org_id: string; name: string; pincode: string; area: string; roles: BusinessRole[]; grade_codes: string[]; entitlements: ModuleKey[] } | null;
  household: boolean;
}

/**
 * After sign-in, brings back what this number already set up on the server (business name, pincode,
 * area, roles, materials, consents, household account), so a returning person is not asked again.
 * Anything already filled in on this device is kept. Returns what was found.
 */
export async function restoreAccount(): Promise<'business' | 'household' | 'both' | 'none' | 'skipped'> {
  const sb = getSupabase();
  if (!sb) return 'skipped';
  const { data, error } = await sb.rpc('my_account');
  // Supabase returns a plain object, not an Error: turn it into one so its message can be shown.
  if (error) throw Object.assign(new Error(error.code ? `${error.message} [${error.code}]` : error.message), { code: error.code });
  const a = data as AccountRow;
  const s = useSessionStore.getState();
  const patch: Partial<ReturnType<typeof useSessionStore.getState>> = {};

  if (a.consents?.privacy_notice_at && !s.consents.privacyNoticeAcceptedAt) {
    patch.consents = { privacyNoticeAcceptedAt: a.consents.privacy_notice_at, whatsappUpdates: a.consents.whatsapp_updates, marketing: a.consents.marketing };
  }
  const b = a.business;
  if (b) {
    patch.orgId = b.org_id;
    if (s.roles.length === 0 && b.roles.length > 0) patch.roles = b.roles;
    if (!s.profile) patch.profile = { name: b.name, pincode: b.pincode, area: b.area, materialIds: b.grade_codes };
    patch.introSeen = true;
  }
  if (a.household) patch.householdReady = true;
  const found = b && a.household ? 'both' : b ? 'business' : a.household ? 'household' : 'none';
  // With only one kind of account there is nothing to choose; with both, the account screen still asks.
  if (!s.accountType && (found === 'business' || found === 'household')) patch.accountType = found;
  useSessionStore.setState(patch);
  if (b) s.setEntitlements(b.entitlements);
  return found;
}
