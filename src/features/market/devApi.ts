import AsyncStorage from '@react-native-async-storage/async-storage';
import { newId } from '@/db/ids';
import { istDateAhead, pincodeProximity, rankOffers, rankRequirements, REQUIREMENT_TTL_DAYS } from './compute';
import type { MarketApi } from './api';
import type { AcceptedOffer, Listing, MarketRequirement, MatchedOffer, MyOffer, MyRequirement, PoolInvitation } from './types';

/**
 * Development stand-in for the market when no Supabase project is configured.
 * Every record is sample data, labelled "(sample)", and it follows the same rules
 * as the server: 7-day expiry, reconfirm, withdraw, accept/decline/withdraw freely.
 */
interface DevState {
  requirements: MarketRequirement[];
  mine: MyRequirement[];
  offers: MyOffer[];
  matched: Record<string, MatchedOffer[]>;
  accepted?: AcceptedOffer[];
  listings: Listing[];
  invitations: PoolInvitation[];
}

const KEY = 'tolofy.devMarket.v1';
/** Reads return copies: handing out live objects would let in-place edits slip past the query cache. */
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const DAY = 86_400_000;

export interface DevContext {
  pincode: string;
  gradeCodes: string[];
  canBuy: boolean;
}

function seed(ctx: DevContext, now = new Date()): DevState {
  const g1 = ctx.gradeCodes[0] ?? 'gatta';
  const g2 = ctx.gradeCodes[1] ?? g1;
  const exp = (ms: number) => new Date(now.getTime() + ms).toISOString();
  const near = `${ctx.pincode.slice(0, 3)}020`;
  const req = (p: Partial<MarketRequirement>): MarketRequirement => ({
    id: newId(), buyerName: 'Sample Paper Mill (sample)', buyerArea: 'Industrial Area', gradeCode: g1, minLotKg: 1000, maxLotKg: 10000, targetKg: 10000,
    indicativeRatePaise: 1050, acceptanceTerms: 'Dry, no plastic or wet bundles', maxMoisturePct: 10, freightTerms: 'buyer_pays', paymentDays: 15,
    deliveryArea: 'Industrial Area', expiresAt: exp(4 * DAY + 5 * 3_600_000), proximity: pincodeProximity(near, ctx.pincode), verifiedTrades: 18,
    myOfferId: null, sample: true, ...p,
  });
  return {
    requirements: rankRequirements([
      req({}),
      req({ buyerName: 'Sample Recyclers (sample)', gradeCode: g2, indicativeRatePaise: 1500, minLotKg: 500, maxLotKg: 5000, targetKg: 3000,
        acceptanceTerms: 'Clean, sorted; weighed at our weighbridge', freightTerms: 'shared', paymentDays: 7, expiresAt: exp(10 * 3_600_000), verifiedTrades: 6 }),
    ]),
    mine: [],
    offers: [],
    matched: {},
    accepted: [],
    listings: ctx.canBuy
      ? [{ id: newId(), sellerOrgId: newId(), sellerName: 'Sample Kabadi (sample)', area: 'Nearby', gradeCode: g1, qtyKg: 850, netRatePaise: 980,
          collectionDate: istDateAhead(2, now), expiresAt: exp(6 * DAY), proximity: 4, verifiedTrades: 3, sample: true }]
      : [],
    invitations: [
      { id: newId(), poolId: newId(), organiserName: 'Sample Aggregators (sample)', organiserArea: 'Nearby', gradeCode: g1, state: 'invited',
        invitedKg: 500, committedKg: null, offeredRatePaise: 1000, freightPaisePerKg: 50, expectedDeductionPct: 2,
        consolidationDate: istDateAhead(5, now), poolStatus: 'planning', targetKg: 10000, poolCommittedKg: 8200, verifiedTrades: 11, sample: true },
    ],
  };
}

export function devMarketApi(ctx: DevContext): MarketApi {
  let state: DevState | null = null;
  const load = async (): Promise<DevState> => {
    if (state) return state;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      state = raw ? (JSON.parse(raw) as DevState) : seed(ctx);
    } catch {
      state = seed(ctx);
    }
    return state;
  };
  const save = async () => {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Dev convenience only.
    }
  };
  const live = (expiresAt: string) => new Date(expiresAt).getTime() > Date.now();
  const ttl = () => new Date(Date.now() + REQUIREMENT_TTL_DAYS * DAY).toISOString();

  return {
    isSample: true,
    async requirements() {
      return copy((await load()).requirements.filter((r) => live(r.expiresAt)));
    },
    async myRequirements() {
      const st = await load();
      return copy(st.mine).map((r) => ({
        ...r,
        status: r.status === 'open' && !live(r.expiresAt) ? 'expired' : r.status,
        offerCount: (st.matched[r.id] ?? []).length,
      }));
    },
    async postRequirement(r) {
      const st = await load();
      const id = newId();
      st.mine.unshift({ id, ...r, status: 'open', expiresAt: ttl(), offerCount: 0, sample: true });
      // Two sample offers so the ranking screen has something to show.
      st.matched[id] = [
        { id: newId(), sellerName: 'Sample Kabadi A (sample)', area: 'Nearby', gradeCode: r.gradeCode, qtyKg: Math.max(r.minLotKg, 1200), netRatePaise: 1000,
          collectionDate: istDateAhead(2), proximity: 4, verifiedTrades: 5, meetsMinLot: true, sample: true },
        { id: newId(), sellerName: 'Sample Kabadi B (sample)', area: 'Nearby', gradeCode: r.gradeCode, qtyKg: Math.max(1, r.minLotKg / 2), netRatePaise: 950,
          collectionDate: istDateAhead(1), proximity: 3, verifiedTrades: 0, meetsMinLot: false, sample: true },
      ];
      await save();
      return id;
    },
    async reconfirmRequirement(id) {
      const st = await load();
      const r = st.mine.find((x) => x.id === id && x.status === 'open');
      if (!r) throw new Error('requirement not found or not open');
      r.expiresAt = ttl();
      await save();
      return r.expiresAt;
    },
    async withdrawRequirement(id) {
      const st = await load();
      const r = st.mine.find((x) => x.id === id);
      if (r) r.status = 'withdrawn';
      await save();
    },
    async matchOffers(id, includeSmall) {
      const all = (await load()).matched[id] ?? [];
      return copy(rankOffers(all.filter((o) => includeSmall || o.meetsMinLot)));
    },
    async acceptOffer(offerId) {
      const st = await load();
      for (const [reqId, list] of Object.entries(st.matched)) {
        const o = list.find((x) => x.id === offerId);
        if (!o) continue;
        st.matched[reqId] = list.filter((x) => x.id !== offerId);
        (st.accepted ??= []).unshift({
          id: o.id, requirementId: reqId, sellerOrgId: newId(), sellerName: o.sellerName, sellerPhone: '+919999999999', area: o.area,
          gradeCode: o.gradeCode, qtyKg: o.qtyKg, netRatePaise: o.netRatePaise, collectionDate: o.collectionDate,
          acceptedAt: new Date().toISOString(), verifiedTrades: o.verifiedTrades, sample: true,
        });
        await save();
        return;
      }
      if ((st.accepted ?? []).some((a) => a.id === offerId)) return;
      throw new Error('offer not found');
    },
    async declineOffer(offerId) {
      const st = await load();
      for (const reqId of Object.keys(st.matched)) st.matched[reqId] = (st.matched[reqId] ?? []).filter((x) => x.id !== offerId);
      await save();
    },
    async acceptedOffers(requirementId) {
      const all = (await load()).accepted ?? [];
      return copy(requirementId ? all.filter((a) => a.requirementId === requirementId) : all);
    },
    async myOffers() {
      return copy((await load()).offers).map((o) => ({ ...o, status: o.status === 'open' && !live(o.expiresAt) ? 'expired' : o.status }));
    },
    async makeOffer(o) {
      const st = await load();
      const req = o.requirementId ? st.requirements.find((r) => r.id === o.requirementId) : null;
      if (o.requirementId && (!req || !live(req.expiresAt))) throw new Error('requirement is no longer open');
      const id = newId();
      st.offers.unshift({ id, ...o, status: 'open', expiresAt: req?.expiresAt ?? ttl(), buyerName: req?.buyerName ?? null, buyerPhone: null, buyerArea: null, sample: true });
      if (req) req.myOfferId = id;
      await save();
      return id;
    },
    async withdrawOffer(id) {
      const st = await load();
      const o = st.offers.find((x) => x.id === id);
      if (o) o.status = 'withdrawn';
      for (const r of st.requirements) if (r.myOfferId === id) r.myOfferId = null;
      await save();
    },
    async listings() {
      return copy((await load()).listings.filter((l) => live(l.expiresAt)));
    },
    async invitations() {
      return copy((await load()).invitations);
    },
    async respond(id, action, kg) {
      const st = await load();
      const inv = st.invitations.find((x) => x.id === id);
      if (!inv) throw new Error('invitation not found');
      if (inv.poolStatus !== 'planning') throw new Error('this pool is no longer taking changes');
      const before = inv.state === 'accepted' ? inv.committedKg ?? 0 : 0;
      if (action === 'accept') {
        if (!kg || kg <= 0 || kg > inv.invitedKg) throw new Error('invalid kg');
        inv.state = 'accepted';
        inv.committedKg = kg;
      } else {
        inv.state = action === 'decline' ? 'declined' : 'withdrawn';
        inv.committedKg = null;
      }
      inv.poolCommittedKg += (inv.committedKg ?? 0) - before;
      await save();
    },
  };
}
