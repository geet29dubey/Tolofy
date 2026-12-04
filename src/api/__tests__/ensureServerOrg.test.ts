import { useSessionStore } from '@/stores/session';
import { ensureServerOrg } from '../onboarding';

const mockRpc = jest.fn();
jest.mock('../supabase', () => ({ getSupabase: () => ({ rpc: mockRpc }) }));

const profile = { name: 'Ramesh Scrap (sample)', pincode: '110001', area: 'Karol Bagh', materialIds: ['paper_mixed'] };

beforeEach(() => {
  mockRpc.mockReset();
  useSessionStore.setState({ userId: 'u1', profile, roles: ['collector'], accountType: null, orgId: null, onboardingKey: null });
});

test('creates the organisation once when the server has none, with a stable key', async () => {
  mockRpc.mockImplementation(async (fn: string) => (fn === 'current_org' ? { data: null, error: null } : { data: 'org-1', error: null }));
  await expect(ensureServerOrg()).resolves.toBe('created');
  const call = mockRpc.mock.calls.find(([fn]) => fn === 'complete_onboarding');
  expect(call?.[1]).toMatchObject({ p_name: profile.name, p_roles: ['collector'], p_grade_codes: ['paper_mixed'] });
  expect(call?.[1].p_idempotency_key).toBe(useSessionStore.getState().onboardingKey);
  expect(useSessionStore.getState().orgId).toBe('org-1');

  mockRpc.mockClear();
  await expect(ensureServerOrg()).resolves.toBe('ok');
  expect(mockRpc).not.toHaveBeenCalled();
});

test('adopts an existing organisation without creating another', async () => {
  mockRpc.mockResolvedValue({ data: 'org-9', error: null });
  await expect(ensureServerOrg()).resolves.toBe('ok');
  expect(mockRpc).toHaveBeenCalledTimes(1);
  expect(useSessionStore.getState().orgId).toBe('org-9');
});

test('does nothing for households or before the profile is saved', async () => {
  useSessionStore.setState({ accountType: 'household' });
  await expect(ensureServerOrg()).resolves.toBe('skipped');
  useSessionStore.setState({ accountType: null, profile: null });
  await expect(ensureServerOrg()).resolves.toBe('skipped');
  expect(mockRpc).not.toHaveBeenCalled();
});
