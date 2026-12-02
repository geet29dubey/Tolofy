/** Business roles. An organisation may hold several. */
export const BUSINESS_ROLES = [
  'collector',
  'aggregator',
  'trader',
  'wholesale_buyer',
  'recycler',
  'generator',
  'service_provider',
] as const;
export type BusinessRole = (typeof BUSINESS_ROLES)[number];

export const MEMBERSHIP_ROLES = ['owner', 'manager', 'worker', 'admin'] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];

export const MATERIAL_CAPABILITIES = ['collect', 'buy', 'sell', 'pool', 'transport', 'process'] as const;
export type MaterialCapability = (typeof MATERIAL_CAPABILITIES)[number];

/** Module entitlements come from subscriptions, never from roles. */
export const MODULES = ['collector', 'trader', 'trader_plus', 'market', 'home'] as const;
export type ModuleKey = (typeof MODULES)[number];
