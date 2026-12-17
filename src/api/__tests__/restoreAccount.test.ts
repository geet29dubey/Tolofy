const mockRpc = jest.fn();
jest.mock('@/api/supabase', () => ({ getSupabase: () => ({ rpc: mockRpc }) }));

import { restoreAccount } from '../onboarding';
import { nextOnboardingStep, useSessionStore } from '@/stores/session';

const business = { org_id: 'org-1', name: 'Sharma Kabadi', pincode: '226010', area: 'Gomti Nagar', roles: ['collector'], grade_codes: ['gatta'], entitlements: ['collector', 'market'] };
const consents = { privacy_notice_at: '2026-12-01T10:00:00Z', whatsapp_updates: true, marketing: false };
const step = (featureHome: boolean) => nextOnboardingStep({ ...useSessionStore.getState(), language: 'en', featureHome });

describe('restoreAccount', () => {
  beforeEach(() => {
    mockRpc.mockReset();
    useSessionStore.getState().signOut();
    useSessionStore.getState().signIn('u1', '+919876543210');
  });

  it('a returning business goes straight to home with its details filled in', async () => {
    mockRpc.mockResolvedValue({ data: { consents, business, household: false }, error: null });
    await expect(restoreAccount()).resolves.toBe('business');
    const s = useSessionStore.getState();
    expect(s.profile).toEqual({ name: 'Sharma Kabadi', pincode: '226010', area: 'Gomti Nagar', materialIds: ['gatta'] });
    expect(s.roles).toEqual(['collector']);
    expect(s.orgId).toBe('org-1');
    expect(s.consents.whatsappUpdates).toBe(true);
    expect(step(true)).toBe('done');
    expect(step(false)).toBe('done');
  });

  it('a returning household goes to its home screen', async () => {
    mockRpc.mockResolvedValue({ data: { consents, business: null, household: true }, error: null });
    await expect(restoreAccount()).resolves.toBe('household');
    expect(step(true)).toBe('householdDone');
  });

  it('with both accounts, the person still chooses which one', async () => {
    mockRpc.mockResolvedValue({ data: { consents, business, household: true }, error: null });
    await expect(restoreAccount()).resolves.toBe('both');
    expect(step(true)).toBe('account');
  });

  it('a new number goes through setup as before', async () => {
    mockRpc.mockResolvedValue({ data: { consents: { privacy_notice_at: null, whatsapp_updates: false, marketing: false }, business: null, household: false }, error: null });
    await expect(restoreAccount()).resolves.toBe('none');
    expect(step(true)).toBe('privacy');
  });

  it('keeps what is already filled in on this device', async () => {
    useSessionStore.getState().setProfile({ name: 'Local name', pincode: '110001', area: 'CP', materialIds: [] });
    mockRpc.mockResolvedValue({ data: { consents, business, household: false }, error: null });
    await restoreAccount();
    expect(useSessionStore.getState().profile?.name).toBe('Local name');
  });
});

describe('restoreAccount errors', () => {
  it('turns a Supabase error into a readable message', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'Could not find the function public.my_account', code: 'PGRST202' } });
    await expect(restoreAccount()).rejects.toThrow('Could not find the function public.my_account [PGRST202]');
  });
});
