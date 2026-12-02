import type { BusinessRole, ModuleKey } from './roles';

export type TabKey =
  | 'home'
  | 'hisaab'
  | 'stock'
  | 'market'
  | 'pools'
  | 'reconcile'
  | 'dues'
  | 'reports'
  | 'profile';

const CORE_TABS: TabKey[] = ['home', 'hisaab', 'stock', 'market'];
const TRADER_TABS: TabKey[] = ['pools', 'reconcile', 'dues', 'reports'];

const TRADING_ROLES: ReadonlySet<BusinessRole> = new Set([
  'aggregator',
  'trader',
  'wholesale_buyer',
  'recycler',
]);

export interface AccessContext {
  roles: readonly BusinessRole[];
  entitlements: readonly ModuleKey[];
}

/**
 * Decides which tabs are visible. This only shapes the UI: the database (RLS)
 * and API enforce access. Collector tools are always free and always shown.
 */
export function visibleTabs({ roles, entitlements }: AccessContext): TabKey[] {
  const tabs = [...CORE_TABS];
  const hasTrader = entitlements.includes('trader') || entitlements.includes('trader_plus');
  const tradingRole = roles.some((r) => TRADING_ROLES.has(r));
  // With Trader tabs the bar would hold 9 items; Profile then moves to the header to keep labels readable.
  if (hasTrader && tradingRole) return [...tabs, ...TRADER_TABS];
  tabs.push('profile');
  return tabs;
}

export function canManageTeam(entitlements: readonly ModuleKey[]): boolean {
  return entitlements.includes('trader_plus');
}
