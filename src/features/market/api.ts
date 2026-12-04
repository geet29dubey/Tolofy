import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AcceptedOffer,
  Listing,
  MarketRequirement,
  MatchedOffer,
  MyOffer,
  MyRequirement,
  NewOffer,
  NewRequirement,
  PoolInvitation,
} from './types';

/** Market reads and writes. Online-only: market data belongs to several businesses, so it never lives in the offline ledger. */
export interface MarketApi {
  readonly isSample: boolean;
  requirements(): Promise<MarketRequirement[]>;
  myRequirements(): Promise<MyRequirement[]>;
  postRequirement(r: NewRequirement, idempotencyKey: string): Promise<string>;
  reconfirmRequirement(id: string): Promise<string>;
  withdrawRequirement(id: string): Promise<void>;
  matchOffers(requirementId: string, includeSmall: boolean): Promise<MatchedOffer[]>;
  /** Buyer: accept or decline an offer on one of my requirements. */
  acceptOffer(offerId: string): Promise<void>;
  declineOffer(offerId: string): Promise<void>;
  /** Buyer: offers I accepted (with the seller's number), optionally for one requirement. */
  acceptedOffers(requirementId?: string): Promise<AcceptedOffer[]>;
  myOffers(): Promise<MyOffer[]>;
  makeOffer(o: NewOffer, idempotencyKey: string): Promise<string>;
  withdrawOffer(id: string): Promise<void>;
  listings(): Promise<Listing[]>;
  invitations(): Promise<PoolInvitation[]>;
  respond(invitationId: string, action: 'accept' | 'decline' | 'withdraw', kg?: number): Promise<void>;
}

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v);
const s = (v: unknown) => (v == null ? '' : String(v));
const ns = (v: unknown) => (v == null ? null : String(v));
const nn = (v: unknown) => (v == null ? null : Number(v));

async function rpc<T>(sb: SupabaseClient, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}

export function supabaseMarketApi(sb: SupabaseClient): MarketApi {
  return {
    isSample: false,
    async requirements() {
      const rows = await rpc<Row[]>(sb, 'list_market_requirements');
      return rows.map((r) => ({
        id: s(r.id), buyerName: s(r.buyer_name), buyerArea: s(r.buyer_area), gradeCode: s(r.grade_code), minLotKg: n(r.min_lot_kg),
        maxLotKg: n(r.max_lot_kg), targetKg: n(r.target_kg), indicativeRatePaise: nn(r.indicative_rate_paise), acceptanceTerms: s(r.acceptance_terms),
        maxMoisturePct: nn(r.max_moisture_pct), freightTerms: s(r.freight_terms) as MarketRequirement['freightTerms'], paymentDays: n(r.payment_days),
        deliveryArea: s(r.delivery_area), expiresAt: s(r.expires_at), proximity: n(r.proximity), verifiedTrades: n(r.verified_trades),
        myOfferId: ns(r.my_offer_id), sample: !!r.sample,
      }));
    },
    async myRequirements() {
      const rows = await rpc<Row[]>(sb, 'my_requirements');
      return rows.map((r) => ({
        id: s(r.id), gradeCode: s(r.grade_code), minLotKg: n(r.min_lot_kg), maxLotKg: n(r.max_lot_kg), targetKg: n(r.target_kg),
        indicativeRatePaise: nn(r.indicative_rate_paise), acceptanceTerms: s(r.acceptance_terms), maxMoisturePct: nn(r.max_moisture_pct),
        freightTerms: s(r.freight_terms) as MyRequirement['freightTerms'], paymentDays: n(r.payment_days), deliveryArea: s(r.delivery_area),
        status: s(r.status) as MyRequirement['status'], expiresAt: s(r.expires_at), offerCount: n(r.offer_count), sample: !!r.sample,
      }));
    },
    postRequirement: (r, key) =>
      rpc<string>(sb, 'post_requirement', {
        p_idempotency_key: key,
        p_payload: {
          grade_code: r.gradeCode, min_lot_kg: r.minLotKg, max_lot_kg: r.maxLotKg, target_kg: r.targetKg, indicative_rate_paise: r.indicativeRatePaise,
          acceptance_terms: r.acceptanceTerms, max_moisture_pct: r.maxMoisturePct, freight_terms: r.freightTerms, payment_days: r.paymentDays,
          delivery_pincode: r.deliveryPincode, delivery_area: r.deliveryArea,
        },
      }),
    reconfirmRequirement: (id) => rpc<string>(sb, 'reconfirm_requirement', { p_id: id }),
    withdrawRequirement: (id) => rpc<void>(sb, 'withdraw_requirement', { p_id: id }),
    async matchOffers(id, includeSmall) {
      const rows = await rpc<Row[]>(sb, 'match_offers', { p_requirement: id, p_include_small: includeSmall });
      return rows.map((r) => ({
        id: s(r.id), sellerName: s(r.seller_name), area: s(r.area), gradeCode: s(r.grade_code), qtyKg: n(r.qty_kg), netRatePaise: nn(r.net_rate_paise),
        collectionDate: s(r.collection_date), proximity: n(r.proximity), verifiedTrades: n(r.verified_trades), meetsMinLot: !!r.meets_min_lot, sample: !!r.sample,
      }));
    },
    async myOffers() {
      const rows = await rpc<Row[]>(sb, 'my_offers');
      return rows.map((r) => ({
        id: s(r.id), requirementId: ns(r.requirement_id), gradeCode: s(r.grade_code), qtyKg: n(r.qty_kg), netRatePaise: nn(r.net_rate_paise),
        collectionDate: s(r.collection_date), status: s(r.status) as MyOffer['status'], expiresAt: s(r.expires_at), buyerName: ns(r.buyer_name),
        buyerPhone: ns(r.buyer_phone), buyerArea: ns(r.buyer_area), sample: !!r.sample,
      }));
    },
    acceptOffer: (id) => rpc<void>(sb, 'accept_offer', { p_offer: id }),
    declineOffer: (id) => rpc<void>(sb, 'decline_offer', { p_offer: id }),
    async acceptedOffers(requirementId) {
      const rows = await rpc<Row[]>(sb, 'my_accepted_offers', { p_requirement: requirementId ?? null });
      return rows.map((r) => ({
        id: s(r.id), requirementId: s(r.requirement_id), sellerOrgId: s(r.seller_org_id), sellerName: s(r.seller_name), sellerPhone: ns(r.seller_phone),
        area: s(r.area), gradeCode: s(r.grade_code), qtyKg: n(r.qty_kg), netRatePaise: nn(r.net_rate_paise), collectionDate: s(r.collection_date),
        acceptedAt: s(r.accepted_at), verifiedTrades: n(r.verified_trades), sample: !!r.sample,
      }));
    },
    makeOffer: (o, key) =>
      rpc<string>(sb, 'make_offer', {
        p_idempotency_key: key,
        p_payload: { requirement_id: o.requirementId, grade_code: o.gradeCode, qty_kg: o.qtyKg, net_rate_paise: o.netRatePaise, collection_date: o.collectionDate },
      }),
    withdrawOffer: (id) => rpc<void>(sb, 'withdraw_offer', { p_id: id }),
    async listings() {
      const rows = await rpc<Row[]>(sb, 'list_market_listings');
      return rows.map((r) => ({
        id: s(r.id), sellerOrgId: s(r.seller_org_id), sellerName: s(r.seller_name), area: s(r.area), gradeCode: s(r.grade_code), qtyKg: n(r.qty_kg),
        netRatePaise: nn(r.net_rate_paise), collectionDate: s(r.collection_date), expiresAt: s(r.expires_at), proximity: n(r.proximity),
        verifiedTrades: n(r.verified_trades), sample: !!r.sample,
      }));
    },
    async invitations() {
      const rows = await rpc<Row[]>(sb, 'my_pool_invitations');
      return rows.map((r) => ({
        id: s(r.id), poolId: s(r.pool_id), organiserName: s(r.organiser_name), organiserArea: s(r.organiser_area), gradeCode: s(r.grade_code),
        state: s(r.state) as PoolInvitation['state'], invitedKg: n(r.invited_kg), committedKg: nn(r.committed_kg), offeredRatePaise: n(r.offered_rate_paise),
        freightPaisePerKg: n(r.freight_paise_per_kg), expectedDeductionPct: n(r.expected_deduction_pct), consolidationDate: s(r.consolidation_date),
        poolStatus: s(r.pool_status) as PoolInvitation['poolStatus'], targetKg: n(r.target_kg), poolCommittedKg: n(r.pool_committed_kg),
        verifiedTrades: n(r.verified_trades), sample: !!r.sample,
      }));
    },
    respond: (id, action, kg) => rpc<void>(sb, 'respond_to_invitation', { p_commitment: id, p_action: action, p_kg: kg ?? null }),
  };
}
