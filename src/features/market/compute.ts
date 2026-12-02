import type { MarketRequirement, MatchedOffer } from './types';

export const REQUIREMENT_TTL_DAYS = 7;
export const MIN_PINCODE_PREFIX = 2;

export interface Countdown {
  expired: boolean;
  days: number;
  hours: number;
  /** Less than a day left: shown in amber. */
  urgent: boolean;
}

export function countdown(expiresAt: string, now: Date = new Date()): Countdown {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) return { expired: true, days: 0, hours: 0, urgent: true };
  const totalHours = Math.floor(ms / 3_600_000);
  return { expired: false, days: Math.floor(totalHours / 24), hours: totalHours % 24, urgent: ms < 24 * 3_600_000 };
}

/** Length of the shared prefix of two pincodes (0–6). Same first two digits ≈ same postal region. */
export function pincodeProximity(a: string, b: string): number {
  let n = 0;
  while (n < 6 && a[n] !== undefined && a[n] === b[n]) n++;
  return n;
}

export interface InvitationNet {
  kg: number;
  grossPaise: number;
  freightPaise: number;
  deductionPaise: number;
  netPaise: number;
  netPerKgPaise: number;
}

/** What the collector receives for committing `kg` to a pool, after freight share and expected quality deductions. */
export function invitationNet(kg: number, offeredRatePaise: number, freightPaisePerKg: number, expectedDeductionPct: number): InvitationNet {
  const tenths = Math.round(kg * 10);
  const grossPaise = Math.round((tenths * offeredRatePaise) / 10);
  const freightPaise = Math.round((tenths * freightPaisePerKg) / 10);
  const deductionPaise = Math.round((grossPaise * expectedDeductionPct) / 100);
  const netPaise = Math.max(0, grossPaise - freightPaise - deductionPaise);
  return { kg: tenths / 10, grossPaise, freightPaise, deductionPaise, netPaise, netPerKgPaise: tenths > 0 ? Math.round((netPaise * 10) / tenths) : 0 };
}

/** Collector's view: best indicative rate, then nearest, then shortest payment days, then confirmed record. Mirrors list_market_requirements(). */
export function rankRequirements(rs: readonly MarketRequirement[]): MarketRequirement[] {
  return [...rs].sort(
    (a, b) =>
      (b.indicativeRatePaise ?? -1) - (a.indicativeRatePaise ?? -1) ||
      b.proximity - a.proximity ||
      a.paymentDays - b.paymentDays ||
      b.verifiedTrades - a.verifiedTrades ||
      a.expiresAt.localeCompare(b.expiresAt),
  );
}

/** Buyer's view: lowest net rate, then nearest, then confirmed record. Mirrors match_offers(). */
export function rankOffers(os: readonly MatchedOffer[]): MatchedOffer[] {
  return [...os].sort(
    (a, b) =>
      (a.netRatePaise ?? Number.MAX_SAFE_INTEGER) - (b.netRatePaise ?? Number.MAX_SAFE_INTEGER) ||
      b.proximity - a.proximity ||
      b.verifiedTrades - a.verifiedTrades,
  );
}

/** YYYY-MM-DD in IST, `daysAhead` from now. */
export function istDateAhead(daysAhead: number, now: Date = new Date()): string {
  const d = new Date(now.getTime() + 5.5 * 3_600_000 + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}
