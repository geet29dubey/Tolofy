import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ModuleKey } from '@/features/access/roles';
import { newId, newToken } from '@/db/ids';
import type { TraderApi, NewPool, SubscriptionView, TeamView, Plan } from './api';
import type { Allocation, LoadCost, LoadDetail, Observation, PoolSummary, ReconException } from './types';
import type { PublicWeighment, Settlement } from '@/features/trust/types';
import { latestDisputeFor, openDispute } from '@/features/trust/devStore';
import { toIstParts } from '@/lib/format';

/**
 * Development stand-in for Trader when no backend is configured. Same rules as the
 * server (paid module, locks, versioned weighments), sample commitments labelled "(sample)".
 */
interface DevPool extends PoolSummary {
  allocations: (Allocation & { released: boolean })[];
  commitments: { id: string; supplierName: string; committedKg: number; ratePaise: number }[];
  manifest: LoadDetail['manifest'];
  observations: Observation[];
  exceptions: ReconException[];
  costs: LoadCost[];
}
interface DevState {
  settlements?: Settlement[];
  pools: DevPool[];
  sub: SubscriptionView['subscription'];
  pilotUsed: boolean;
  payments: SubscriptionView['payments'];
  team: TeamView;
}

export const DEV_PLANS: Plan[] = [
  { code: 'trader_pilot', name: 'Trader pilot (30 days)', pricePaise: 29900, billingInterval: 'one_time', durationDays: 30, maxUsers: 1, maxWarehouses: 1 },
  { code: 'trader', name: 'Trader', pricePaise: 149900, billingInterval: 'month', durationDays: null, maxUsers: 1, maxWarehouses: 1 },
  { code: 'trader_plus', name: 'Trader Plus', pricePaise: 299900, billingInterval: 'month', durationDays: null, maxUsers: 10, maxWarehouses: 5 },
];
const PLAN_MODULES: Record<string, ModuleKey[]> = { trader_pilot: ['trader'], trader: ['trader'], trader_plus: ['trader', 'trader_plus'] };

export interface DevTraderContext {
  entitlements: () => ModuleKey[];
  setEntitlements: (m: ModuleKey[]) => void;
  /** Own stock per grade (kg) and average buy cost (paise/kg), from the phone's ledger. */
  ownStock: () => Promise<{ gradeCode: string; kg: number; avgCostPaise: number }[]>;
  ownerPhone: string;
}

const KEY = 'tolofy.devTrader.v1';
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = (message: string, code?: string): never => {
  throw Object.assign(new Error(message), { code, hint: code === '42501' ? 'subscription_required' : undefined });
};

export function devTraderApi(ctx: DevTraderContext): TraderApi {
  let state: DevState | null = null;
  const load = async (): Promise<DevState> => {
    if (state) return state;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      state = raw ? (JSON.parse(raw) as DevState) : null;
    } catch {
      state = null;
    }
    state ??= { pools: [], sub: null, pilotUsed: false, payments: [], team: { seats: 1, members: [{ userId: 'me', role: 'owner', phone: ctx.ownerPhone, joinedAt: new Date().toISOString() }], invites: [] } };
    return state;
  };
  const save = async () => {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // dev only
    }
  };
  const need = (m: ModuleKey = 'trader') => {
    const e = ctx.entitlements();
    if (!(e.includes(m) || (m === 'trader' && e.includes('trader_plus')))) fail('Tolofy Trader is not active for this business', '42501');
  };
  const pool = async (id: string) => (await load()).pools.find((p) => p.id === id) ?? fail('pool not found', 'P0002');
  const summary = (p: DevPool): PoolSummary => {
    const { allocations, commitments, manifest, observations, exceptions, costs, ...rest } = p;
    return { ...rest, reservedKg: allocations.filter((a) => !a.released).reduce((a, l) => a + l.kg, 0),
      committedKg: commitments.reduce((a, c) => a + c.committedKg, 0), invitedCount: commitments.length, manifestId: manifest?.id ?? null };
  };
  const reservedOwn = (st: DevState, grade: string) =>
    st.pools.filter((p) => p.status === 'planning' || p.status === 'locked')
      .flatMap((p) => p.allocations).filter((a) => a.kind === 'own_stock' && !a.released && a.gradeCode === grade).reduce((x, a) => x + a.kg, 0);

  const api: TraderApi = {
    isSample: true,
    async myPools() {
      need();
      return copy((await load()).pools.map(summary));
    },
    async createPool(p: NewPool) {
      need();
      const st = await load();
      const id = newId();
      st.pools.unshift({
        id, gradeCode: p.gradeCode, targetKg: p.targetKg, status: 'planning', consolidationDate: p.consolidationDate, buyerName: p.buyerName,
        buyerRatePaise: p.buyerRatePaise, buyerPaymentDays: p.buyerPaymentDays, requirementId: p.requirementId, reservedKg: 0, committedKg: 0,
        invitedCount: 1, manifestId: null, sample: true, allocations: [], manifest: null, observations: [], exceptions: [], costs: [],
        // One accepted sample commitment so the builder has a supplier lot to reserve.
        commitments: [{ id: newId(), supplierName: 'Sample Kabadi (sample)', committedKg: Math.min(800, p.targetKg), ratePaise: 1000 }],
      });
      await save();
      return id;
    },
    async setEconomics(id, e) {
      need();
      const p = await pool(id);
      if (p.status !== 'planning') fail('pool is locked', '55000');
      Object.assign(p, Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined)));
      await save();
    },
    async candidates(id) {
      need();
      const st = await load();
      const p = await pool(id);
      const stock = await ctx.ownStock();
      return {
        commitments: p.commitments.map((c) => ({ ...c, allocatedKg: p.allocations.filter((a) => !a.released && a.supplierName === c.supplierName && a.kind === 'commitment').reduce((x, a) => x + a.kg, 0) })),
        ownStock: stock.filter((s) => s.gradeCode === p.gradeCode).map((s) => ({ gradeCode: s.gradeCode, availableKg: Math.max(0, s.kg - reservedOwn(st, s.gradeCode)), avgCostPaise: s.avgCostPaise }))
          .filter((s) => s.availableKg > 0),
      };
    },
    async inviteToPool() {
      need();
      return newId();
    },
    async reserveLot(id, lot) {
      need();
      const st = await load();
      const p = await pool(id);
      if (p.status !== 'planning') fail('pool is locked', '55000');
      if (!(lot.kg > 0)) fail('kg must be positive', '22023');
      const reserved = p.allocations.filter((a) => !a.released).reduce((x, a) => x + a.kg, 0);
      if (reserved + lot.kg > p.targetKg) fail(`this would overfill the load (target ${p.targetKg} kg)`, '22023');
      if (lot.kind === 'commitment') {
        const c = p.commitments.find((x) => x.id === lot.commitmentId) ?? fail('commitment not found', 'P0002');
        const used = p.allocations.filter((a) => !a.released && a.kind === 'commitment' && a.supplierName === c.supplierName).reduce((x, a) => x + a.kg, 0);
        if (lot.kg > c.committedKg - used) fail(`only ${c.committedKg - used} kg left on this commitment`, '22023');
        p.allocations.push({ id: newId(), kind: 'commitment', supplierName: c.supplierName, kg: lot.kg, ratePaise: c.ratePaise, gradeCode: p.gradeCode, released: false });
      } else {
        const s = (await ctx.ownStock()).find((x) => x.gradeCode === lot.gradeCode);
        const left = (s?.kg ?? 0) - reservedOwn(st, lot.gradeCode);
        if (lot.kg > left) fail(`only ${left} kg in stock`, '22023');
        p.allocations.push({ id: newId(), kind: 'own_stock', supplierName: 'Own stock', kg: lot.kg, ratePaise: lot.ratePaise ?? s?.avgCostPaise ?? 0, gradeCode: lot.gradeCode, released: false });
      }
      await save();
      return newId();
    },
    async releaseLot(allocationId) {
      need();
      const st = await load();
      const p = st.pools.find((x) => x.allocations.some((a) => a.id === allocationId)) ?? fail('allocation not found', 'P0002');
      if (p.status !== 'planning') fail('allocation not found or pool locked', 'P0002');
      p.allocations.find((a) => a.id === allocationId)!.released = true;
      await save();
    },
    async lockPool(id) {
      need();
      const p = await pool(id);
      if (p.status !== 'planning') fail('pool is not planning', '55000');
      if (!p.allocations.some((a) => !a.released)) fail('reserve at least one lot before locking', '22023');
      p.status = 'locked';
      await save();
    },
    async createManifest(id, m) {
      need();
      const p = await pool(id);
      if (p.status !== 'locked') fail('lock the pool before dispatch', '55000');
      if (!m.buyerReconfirmed) fail("reconfirm the buyer's demand before dispatch", '22023');
      const now = new Date().toISOString();
      p.manifest = { id: newId(), vehicleNo: m.vehicleNo.toUpperCase(), driverName: m.driverName, buyerReconfirmedAt: now, buyerReconfirmNote: m.note, buyerDeductionPaise: 0, dispatchedAt: now };
      p.status = 'dispatched';
      await save();
      return p.manifest.id;
    },
    async loadDetail(id) {
      need();
      const p = await pool(id);
      const { allocations, manifest, observations, exceptions, costs } = p;
      const { id: pid, gradeCode, targetKg, status, consolidationDate, buyerName, buyerRatePaise, buyerPaymentDays, sample } = p;
      return copy({ pool: { id: pid, gradeCode, targetKg, status, consolidationDate, buyerName, buyerRatePaise, buyerPaymentDays, sample },
        allocations: allocations.filter((a) => !a.released), manifest, observations, exceptions, costs });
    },
    async recordWeighment(manifestId, w) {
      need();
      const st = await load();
      const p = st.pools.find((x) => x.manifest?.id === manifestId) ?? fail('manifest not found', 'P0002');
      const sameStep = p.observations.filter((o) => o.step === w.step);
      const latest = sameStep.find((o) => !p.observations.some((n) => n.supersedesId === o.id));
      if (w.supersedesId) {
        if (latest?.id !== w.supersedesId) fail('can only correct the latest reading for this step', '55000');
      } else if (sameStep.length) fail('this step already has a weight; record a correction instead', '23505');
      const id = newId();
      p.observations.push({ id, step: w.step, kg: Math.round(w.kg * 10) / 10, source: w.source, ticketNo: w.ticketNo, evidencePath: null, party: w.party,
        observedAt: new Date().toISOString(), version: (latest && w.supersedesId ? latest.version : 0) + 1, supersedesId: w.supersedesId });
      await save();
      return id;
    },
    async recordException(manifestId, x) {
      need();
      const st = await load();
      const p = st.pools.find((q) => q.manifest?.id === manifestId) ?? fail('manifest not found', 'P0002');
      const old = x.supersedesId ? p.exceptions.find((e) => e.id === x.supersedesId) : undefined;
      const id = newId();
      p.exceptions.push({ id, ...x, version: (old?.version ?? 0) + 1, createdAt: new Date().toISOString() });
      await save();
      return id;
    },
    async setBuyerDeduction(manifestId, paise) {
      need();
      const st = await load();
      const p = st.pools.find((q) => q.manifest?.id === manifestId) ?? fail('manifest not found', 'P0002');
      p.manifest!.buyerDeductionPaise = paise;
      await save();
    },
    async addCost(id, c) {
      need();
      const p = await pool(id);
      p.costs.push({ id: newId(), ...c });
      await save();
      return p.costs[p.costs.length - 1]!.id;
    },
    async closePool(id) {
      need();
      const p = await pool(id);
      const latest = (step: string) => p.observations.filter((o) => o.step === step).find((o) => !p.observations.some((n) => n.supersedesId === o.id));
      const acc = latest('accepted');
      if (p.status !== 'dispatched' || !acc) fail('record the accepted weight before closing', '55000');
      p.status = 'closed';
      // What is owed now: buyer receivable and each supplier's payable (record only).
      const st = await load();
      st.settlements ??= [];
      const today = new Date();
      const istDate = (d: Date) => { const x = toIstParts(d); return `${x.year}-${String(x.month + 1).padStart(2, '0')}-${String(x.day).padStart(2, '0')}`; };
      const add = (partyName: string, side: Settlement['side'], amountPaise: number, dueDate: string) =>
        st.settlements!.push({ id: newId(), poolId: p.id, gradeCode: p.gradeCode, partyName, side, amountPaise, paidPaise: 0, duePaise: amountPaise, dueDate,
          disputedPaise: 0, disputeNote: null, state: 'pending', sample: true, payments: [] });
      add(p.buyerName ?? 'Buyer', 'receivable', Math.max(0, Math.round(acc!.kg * (p.buyerRatePaise ?? 0)) - (p.manifest?.buyerDeductionPaise ?? 0)),
        istDate(new Date(new Date(acc!.observedAt).getTime() + (p.buyerPaymentDays ?? 0) * 86_400_000)));
      const reserved = p.allocations.filter((a) => !a.released).reduce((x, a) => x + a.kg, 0);
      const receipt = latest('supplier_receipt')?.kg;
      const scale = receipt && reserved ? receipt / reserved : 1;
      const bySupplier = new Map<string, number>();
      for (const a of p.allocations.filter((x) => !x.released && x.kind === 'commitment')) bySupplier.set(a.supplierName, (bySupplier.get(a.supplierName) ?? 0) + a.kg * a.ratePaise);
      for (const [name, paise] of bySupplier) add(name, 'payable', Math.round(paise * scale), istDate(today));
      await save();
    },
    async shareWeighment(observationId) {
      need();
      const st = await load();
      const o = st.pools.flatMap((x) => x.observations).find((x) => x.id === observationId) ?? fail('weighment not found', 'P0002');
      o.shareToken ??= newToken();
      o.counterpartyStatus ??= 'pending';
      await save();
      return o.shareToken;
    },
    async settlements() {
      need();
      const st = await load();
      const today = new Date().toISOString().slice(0, 10);
      return copy((st.settlements ?? []).map((x) => {
        const paid = x.payments.reduce((a, pm) => a + pm.amountPaise, 0);
        const state: Settlement['state'] = x.disputedPaise > 0 ? 'disputed' : paid >= x.amountPaise ? 'paid' : x.dueDate < today ? 'overdue' : paid > 0 ? 'partially_paid' : 'pending';
        return { ...x, paidPaise: paid, duePaise: Math.max(0, x.amountPaise - paid), state };
      }).sort((a, b) => Number(a.state === 'paid') - Number(b.state === 'paid') || a.dueDate.localeCompare(b.dueDate)));
    },
    async recordSettlementPayment(id, amountPaise, reference) {
      need();
      const x = ((await load()).settlements ?? []).find((y) => y.id === id) ?? fail('settlement not found', 'P0002');
      if (!(amountPaise > 0)) fail('amount must be positive', '22023');
      x.payments.push({ amountPaise, reference, paidAt: new Date().toISOString() });
      await save();
      return newId();
    },
    async setSettlementDispute(id, paise, note) {
      need();
      const x = ((await load()).settlements ?? []).find((y) => y.id === id) ?? fail('settlement not found', 'P0002');
      if (paise > x.amountPaise) fail('amount too large', 'P0002');
      x.disputedPaise = paise;
      x.disputeNote = note;
      if (paise > 0) await openDispute({ subjectType: 'settlement', subjectId: id, disputedPaise: paise, reason: note, raisedBy: 'owner', counterpartyName: x.partyName });
      await save();
    },
    async team() {
      const st = await load();
      return copy({ ...st.team, seats: ctx.entitlements().includes('trader_plus') ? 10 : 1 });
    },
    async inviteMember(phone, role) {
      need('trader_plus');
      const st = await load();
      if (st.team.members.length + st.team.invites.length >= 10) fail('all 10 seats are in use', '54000');
      st.team.invites.push({ id: newId(), phone, role, expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() });
      await save();
      return newToken();
    },
    async removeMember(userId) {
      const st = await load();
      st.team.members = st.team.members.filter((m) => m.userId !== userId || m.role === 'owner');
      await save();
    },
    async subscription() {
      const st = await load();
      return copy({ subscription: st.sub, pilotUsed: st.pilotUsed, entitlements: ctx.entitlements(), plans: DEV_PLANS, payments: st.payments });
    },
  };

  /** Dev billing: simulates a verified payment for a plan. Not reachable when a backend is configured. */
  (api as TraderApi & { devActivate: (code: string) => Promise<void> }).devActivate = async (code: string) => {
    const st = await load();
    const plan = DEV_PLANS.find((p) => p.code === code) ?? fail('unknown plan');
    if (code === 'trader_pilot' && st.pilotUsed) fail('The pilot can be used once per business.');
    const start = new Date();
    const end = new Date(start.getTime() + (plan.billingInterval === 'one_time' ? (plan.durationDays ?? 30) : 30) * 86_400_000);
    st.sub = { planCode: code, status: code === 'trader_pilot' ? 'pilot' : 'active', currentPeriodEnd: end.toISOString(), cancelAtPeriodEnd: false };
    if (code === 'trader_pilot') st.pilotUsed = true;
    st.payments.unshift({ planCode: code, amountPaise: plan.pricePaise, paidAt: start.toISOString(), invoiceUrl: null });
    ctx.setEntitlements(PLAN_MODULES[code] ?? []);
    await save();
  };
  /** Dev counterpart of get_public_weighment / acknowledge_weighment for the /w/<token> page. */
  const findObs = async (token: string) => {
    const st = await load();
    for (const p of st.pools) {
      const o = p.observations.find((x) => x.shareToken === token);
      if (o) return { p, o };
    }
    return null;
  };
  Object.assign(api, {
    async devPublicWeighment(token: string): Promise<PublicWeighment | null> {
      const f = await findObs(token);
      if (!f) return null;
      const next = f.p.observations.find((n) => n.supersedesId === f.o.id);
      const d = await latestDisputeFor('weighment', f.o.id);
      return copy({ token, businessName: 'Tolofy (dev preview)', step: f.o.step, kg: f.o.kg, source: f.o.source, ticketNo: f.o.ticketNo, observedAt: f.o.observedAt,
        version: f.o.version, gradeCode: f.p.gradeCode, gradeName: f.p.gradeCode, vehicleNo: f.p.manifest?.vehicleNo ?? '', supersededByKg: next?.kg ?? null,
        counterpartyStatus: f.o.counterpartyStatus ?? 'pending', counterpartyKg: f.o.counterpartyKg ?? null, sample: true,
        dispute: d ? { id: d.id, status: d.status, resolution: d.resolution, resolutionNote: d.resolutionNote, events: d.events } : null });
    },
    async devAckWeighment(token: string, action: 'confirmed' | 'disputed', theirKg: number | null, note: string | null) {
      const f = (await findObs(token)) ?? fail('weighment not found', 'P0002');
      if (f.p.observations.some((n) => n.supersedesId === f.o.id)) fail('this reading has been corrected; ask for the new link', '55000');
      if (action === 'disputed' && (theirKg == null || theirKg < 0)) fail('enter your own weight to dispute', '22023');
      f.o.counterpartyStatus = action;
      f.o.counterpartyKg = theirKg;
      if (action === 'disputed') {
        await openDispute({ subjectType: 'weighment', subjectId: f.o.id, disputedKg: Math.round((theirKg! - f.o.kg) * 10) / 10,
          reason: `${note ?? ''} (their reading ${theirKg} kg)`.trim(), raisedBy: 'counterparty' });
      }
      await save();
    },
  });
  return api;
}

export type DevTraderApi = TraderApi & {
  devActivate: (code: string) => Promise<void>;
  devPublicWeighment: (token: string) => Promise<PublicWeighment | null>;
  devAckWeighment: (token: string, action: 'confirmed' | 'disputed', theirKg: number | null, note: string | null) => Promise<void>;
};
