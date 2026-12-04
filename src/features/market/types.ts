export type FreightTerms = 'buyer_pays' | 'seller_pays' | 'shared';

/** A buyer requirement as a seller sees it in the market. */
export interface MarketRequirement {
  id: string;
  buyerName: string;
  buyerArea: string;
  gradeCode: string;
  minLotKg: number;
  maxLotKg: number;
  targetKg: number;
  indicativeRatePaise: number | null;
  acceptanceTerms: string;
  maxMoisturePct: number | null;
  freightTerms: FreightTerms;
  paymentDays: number;
  deliveryArea: string;
  expiresAt: string;
  proximity: number; // shared pincode prefix length, 0–6
  verifiedTrades: number; // receipts confirmed by both sides in the last 180 days
  myOfferId: string | null;
  sample: boolean;
}

/** A requirement as its buyer sees it. */
export interface MyRequirement {
  id: string;
  gradeCode: string;
  minLotKg: number;
  maxLotKg: number;
  targetKg: number;
  indicativeRatePaise: number | null;
  acceptanceTerms: string;
  maxMoisturePct: number | null;
  freightTerms: FreightTerms;
  paymentDays: number;
  deliveryArea: string;
  status: 'open' | 'expired' | 'fulfilled' | 'withdrawn';
  expiresAt: string;
  offerCount: number;
  sample: boolean;
}

export interface MyOffer {
  id: string;
  requirementId: string | null; // null = stock listing
  gradeCode: string;
  qtyKg: number;
  netRatePaise: number | null;
  collectionDate: string;
  status: 'open' | 'expired' | 'accepted' | 'declined' | 'withdrawn';
  expiresAt: string;
  buyerName: string | null;
  /** Only after the buyer accepts: the buyer's number and where to deliver. */
  buyerPhone: string | null;
  buyerArea: string | null;
  sample: boolean;
}

/** An offer the buyer accepted: the two sides now settle it directly, at weighing. */
export interface AcceptedOffer {
  id: string;
  requirementId: string;
  sellerOrgId: string;
  sellerName: string;
  sellerPhone: string | null;
  area: string;
  gradeCode: string;
  qtyKg: number;
  netRatePaise: number | null;
  collectionDate: string;
  acceptedAt: string;
  verifiedTrades: number;
  sample: boolean;
}

export interface MatchedOffer {
  id: string;
  sellerName: string;
  area: string;
  gradeCode: string;
  qtyKg: number;
  netRatePaise: number | null;
  collectionDate: string;
  proximity: number;
  verifiedTrades: number;
  meetsMinLot: boolean;
  sample: boolean;
}

export interface Listing {
  id: string;
  sellerOrgId: string;
  sellerName: string;
  area: string;
  gradeCode: string;
  qtyKg: number;
  netRatePaise: number | null;
  collectionDate: string;
  expiresAt: string;
  proximity: number;
  verifiedTrades: number;
  sample: boolean;
}

export interface PoolInvitation {
  id: string;
  poolId: string;
  organiserName: string;
  organiserArea: string;
  gradeCode: string;
  state: 'invited' | 'accepted' | 'declined' | 'withdrawn';
  invitedKg: number;
  committedKg: number | null;
  offeredRatePaise: number;
  freightPaisePerKg: number;
  expectedDeductionPct: number;
  consolidationDate: string;
  poolStatus: 'planning' | 'locked' | 'dispatched' | 'closed' | 'cancelled';
  targetKg: number;
  poolCommittedKg: number;
  verifiedTrades: number;
  sample: boolean;
}

export interface NewRequirement {
  gradeCode: string;
  minLotKg: number;
  maxLotKg: number;
  targetKg: number;
  indicativeRatePaise: number | null;
  acceptanceTerms: string;
  maxMoisturePct: number | null;
  freightTerms: FreightTerms;
  paymentDays: number;
  deliveryPincode: string;
  deliveryArea: string;
}

export interface NewOffer {
  requirementId: string | null;
  gradeCode: string;
  qtyKg: number;
  netRatePaise: number | null;
  collectionDate: string; // YYYY-MM-DD
}
