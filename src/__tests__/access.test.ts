import { canManageTeam, visibleTabs } from '@/features/access/tabs';
import { nextOnboardingStep } from '@/stores/session';

describe('visibleTabs', () => {
  it('gives a collector the free tabs only', () => {
    expect(visibleTabs({ roles: ['collector'], entitlements: ['collector', 'market'] })).toEqual([
      'home', 'hisaab', 'stock', 'market', 'profile',
    ]);
  });
  it('does not unlock trader tabs from role alone', () => {
    expect(visibleTabs({ roles: ['aggregator'], entitlements: ['collector'] })).not.toContain('pools');
  });
  it('unlocks trader tabs with entitlement and a trading role', () => {
    const tabs = visibleTabs({ roles: ['collector', 'aggregator'], entitlements: ['collector', 'trader'] });
    expect(tabs).toEqual(['home', 'hisaab', 'stock', 'market', 'pools', 'reconcile', 'dues', 'reports']); // profile moves to the header
  });
  it('team management needs Plus', () => {
    expect(canManageTeam(['trader'])).toBe(false);
    expect(canManageTeam(['trader_plus'])).toBe(true);
  });
});

describe('nextOnboardingStep', () => {
  const base = {
    language: 'hi',
    userId: 'u1',
    consents: { privacyNoticeAcceptedAt: '2026-12-02T00:00:00Z', whatsappUpdates: false, marketing: false },
    roles: ['collector'],
    profile: { name: 'A', pincode: '110001', area: 'B', materialIds: ['gatta'] },
    introSeen: true,
  };
  it('is done when everything is filled', () => expect(nextOnboardingStep(base)).toBe('done'));
  it('asks for language first', () => expect(nextOnboardingStep({ ...base, language: null, userId: null })).toBe('language'));
  it('does not need optional consents', () => expect(nextOnboardingStep(base)).toBe('done'));
  it('requires the privacy notice', () =>
    expect(nextOnboardingStep({ ...base, consents: { ...base.consents, privacyNoticeAcceptedAt: null } })).toBe('privacy'));
  it('requires a role', () => expect(nextOnboardingStep({ ...base, roles: [] })).toBe('roles'));
  it('never asks households anything while Home is off', () => {
    expect(nextOnboardingStep({ ...base, accountType: 'household', featureHome: false })).toBe('done');
  });
  it('asks household or business when Home is on', () => {
    expect(nextOnboardingStep({ ...base, featureHome: true, accountType: null })).toBe('account');
    expect(nextOnboardingStep({ ...base, featureHome: true, accountType: 'household', householdReady: false })).toBe('household');
    expect(nextOnboardingStep({ ...base, featureHome: true, accountType: 'household', householdReady: true, roles: [] })).toBe('householdDone');
    expect(nextOnboardingStep({ ...base, featureHome: true, accountType: 'business' })).toBe('done');
  });
});
