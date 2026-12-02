import type { SupabaseClient } from '@supabase/supabase-js';
import type { MembershipRole, ModuleKey } from '@/features/access/roles';
import type { Settlement } from '@/features/trust/types';
import type { CostKind, ExceptionClass, LoadDetail, PoolCandidates, PoolSummary, WeighStep } from './types';

export interface NewPool {
  requirementId: string | null;
  gradeCode: string;
  targetKg: number;
  consolidationDate: string;
  buyerName: string | null;
  buyerRatePaise: number | null;
  buyerPaymentDays: number | null;
}

export interface TeamView {
  seats: number;
  members: { userId: string; role: MembershipRole; phone: string; joinedAt: string }[];
  invites: { id: string; phone: string; role: MembershipRole; expiresAt: string }[];
}

export interface Plan {
  code: string;
  name: string;
  pricePaise: number;
  billingInterval: 'one_time' | 'month';
  durationDays: number | null;
  maxUsers: number;
  maxWarehouses: number;
}

export interface SubscriptionView {
  subscription: { planCode: string; status: string; currentPeriodEnd: string; cancelAtPeriodEnd: boolean } | null;
  pilotUsed: boolean;
  entitlements: ModuleKey[];
  plans: Plan[];
  payments: { planCode: string; amountPaise: number; paidAt: string; invoiceUrl: string | null }[];
}

export interface TraderApi {
  readonly isSample: boolean;
  myPools(): Promise<PoolSummary[]>;
  createPool(p: NewPool, key: string): Promise<string>;
  setEconomics(poolId: string, e: { buyerName?: string; buyerRatePaise?: number; buyerPaymentDays?: number; consolidationDate?: string; targetKg?: number }): Promise<void>;
  candidates(poolId: string): Promise<PoolCandidates>;
  inviteToPool(poolId: string, orgId: string, invitedKg: number, offeredRatePaise: number, freightPaisePerKg: number, expectedDeductionPct: number, key: string): Promise<string>;
  reserveLot(poolId: string, lot: { kind: 'own_stock'; gradeCode: string; kg: number; ratePaise?: number } | { kind: 'commitment'; commitmentId: string; kg: number }, key: string): Promise<string>;
  releaseLot(allocationId: string): Promise<void>;
  lockPool(poolId: string): Promise<void>;
  createManifest(poolId: string, m: { vehicleNo: string; driverName: string | null; buyerReconfirmed: boolean; note: string | null }, key: string): Promise<string>;
  loadDetail(poolId: string): Promise<LoadDetail>;
  recordWeighment(manifestId: string, w: { step: WeighStep; kg: number; source: 'weighbridge' | 'scale' | 'manual'; ticketNo: string | null; party: 'self' | 'supplier' | 'buyer' | 'transporter'; supersedesId: string | null }, key: string): Promise<string>;
  recordException(manifestId: string, x: { fromStep: WeighStep; toStep: WeighStep; diffKg: number; classification: ExceptionClass; note: string | null; evidencePath: string | null; recoveredPaise: number; supersedesId: string | null }, key: string): Promise<string>;
  setBuyerDeduction(manifestId: string, paise: number): Promise<void>;
  addCost(poolId: string, c: { kind: CostKind; amountPaise: number; projected: boolean; note: string | null }, key: string): Promise<string>;
  closePool(poolId: string): Promise<void>;
  shareWeighment(observationId: string): Promise<string>;
  settlements(): Promise<Settlement[]>;
  recordSettlementPayment(obligationId: string, amountPaise: number, reference: string | null, key: string): Promise<string>;
  setSettlementDispute(obligationId: string, disputedPaise: number, note: string): Promise<void>;
  team(): Promise<TeamView>;
  inviteMember(phoneE164: string, role: 'manager' | 'worker'): Promise<string>;
  removeMember(userId: string): Promise<void>;
  subscription(): Promise<SubscriptionView>;
}

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v);
const s = (v: unknown) => (v == null ? '' : String(v));
const ns = (v: unknown) => (v == null ? null : String(v));
const nn = (v: unknown) => (v == null ? null : Number(v));

async function rpc<T>(sb: SupabaseClient, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code, hint: error.hint });
  return data as T;
}

const toPool = (r: Row): PoolSummary => ({
  id: s(r.id), gradeCode: s(r.grade_code), targetKg: n(r.target_kg), status: s(r.status) as PoolSummary['status'],
  consolidationDate: s(r.consolidation_date), buyerName: ns(r.buyer_name), buyerRatePaise: nn(r.buyer_rate_paise),
  buyerPaymentDays: nn(r.buyer_payment_days), requirementId: ns(r.requirement_id), reservedKg: n(r.reserved_kg ?? 0),
  committedKg: n(r.committed_kg ?? 0), invitedCount: n(r.invited_count ?? 0), manifestId: ns(r.manifest_id), sample: !!r.sample,
});

export function supabaseTraderApi(sb: SupabaseClient): TraderApi {
  return {
    isSample: false,
    myPools: async () => (await rpc<Row[]>(sb, 'my_pools')).map(toPool),
    createPool: (p, key) =>
      rpc(sb, 'create_pool', {
        p_idempotency_key: key,
        p_payload: { requirement_id: p.requirementId, grade_code: p.gradeCode, target_kg: p.targetKg, consolidation_date: p.consolidationDate,
          buyer_name: p.buyerName, buyer_rate_paise: p.buyerRatePaise, buyer_payment_days: p.buyerPaymentDays },
      }),
    setEconomics: (id, e) =>
      rpc(sb, 'set_pool_economics', { p_pool: id, p_payload: { buyer_name: e.buyerName, buyer_rate_paise: e.buyerRatePaise,
        buyer_payment_days: e.buyerPaymentDays, consolidation_date: e.consolidationDate, target_kg: e.targetKg } }),
    async candidates(id) {
      const r = await rpc<{ commitments: Row[]; own_stock: Row[] }>(sb, 'pool_candidates', { p_pool: id });
      return {
        commitments: r.commitments.map((c) => ({ id: s(c.id), supplierName: s(c.supplier_name), committedKg: n(c.committed_kg), allocatedKg: n(c.allocated_kg), ratePaise: n(c.rate_paise) })),
        ownStock: r.own_stock.map((o) => ({ gradeCode: s(o.grade_code), availableKg: n(o.available_kg), avgCostPaise: n(o.avg_cost_paise) })),
      };
    },
    inviteToPool: (pool, org, kg, rate, freight, ded, key) =>
      rpc(sb, 'invite_to_pool', { p_idempotency_key: key, p_payload: { pool_id: pool, org_id: org, invited_kg: kg, offered_rate_paise: rate,
        freight_paise_per_kg: freight, expected_deduction_pct: ded } }),
    reserveLot: (pool, lot, key) =>
      rpc(sb, 'reserve_lot', { p_idempotency_key: key, p_payload: lot.kind === 'commitment'
        ? { pool_id: pool, kind: 'commitment', commitment_id: lot.commitmentId, kg: lot.kg }
        : { pool_id: pool, kind: 'own_stock', grade_code: lot.gradeCode, kg: lot.kg, rate_paise: lot.ratePaise } }),
    releaseLot: (id) => rpc(sb, 'release_lot', { p_allocation: id }),
    lockPool: (id) => rpc(sb, 'lock_pool', { p_pool: id }),
    createManifest: (pool, m, key) =>
      rpc(sb, 'create_manifest', { p_idempotency_key: key, p_payload: { pool_id: pool, vehicle_no: m.vehicleNo, driver_name: m.driverName,
        buyer_reconfirmed: m.buyerReconfirmed, buyer_reconfirm_note: m.note } }),
    async loadDetail(id) {
      const r = await rpc<Row>(sb, 'load_detail', { p_pool: id });
      const pool = r.pool as Row;
      const man = r.manifest as Row | null;
      return {
        pool: { id: s(pool.id), gradeCode: s(pool.grade_code), targetKg: n(pool.target_kg), status: s(pool.status) as PoolSummary['status'],
          consolidationDate: s(pool.consolidation_date), buyerName: ns(pool.buyer_name), buyerRatePaise: nn(pool.buyer_rate_paise),
          buyerPaymentDays: nn(pool.buyer_payment_days), sample: !!pool.sample },
        allocations: (r.allocations as Row[]).map((a) => ({ id: s(a.id), kind: s(a.kind) as 'own_stock', supplierName: s(a.supplier_name), kg: n(a.kg), ratePaise: n(a.rate_paise), gradeCode: s(a.grade_code) })),
        manifest: man ? { id: s(man.id), vehicleNo: s(man.vehicle_no), driverName: ns(man.driver_name), buyerReconfirmedAt: s(man.buyer_reconfirmed_at),
          buyerReconfirmNote: ns(man.buyer_reconfirm_note), buyerDeductionPaise: n(man.buyer_deduction_paise), dispatchedAt: s(man.dispatched_at) } : null,
        observations: (r.observations as Row[]).map((o) => ({ id: s(o.id), step: s(o.step) as WeighStep, kg: n(o.kg), source: s(o.source) as 'manual',
          ticketNo: ns(o.ticket_no), evidencePath: ns(o.evidence_path), party: s(o.party) as 'self', observedAt: s(o.observed_at), version: n(o.version), supersedesId: ns(o.supersedes_id),
          shareToken: ns(o.share_token), counterpartyStatus: (s(o.counterparty_status) || 'pending') as 'pending', counterpartyKg: nn(o.counterparty_kg) })),
        exceptions: (r.exceptions as Row[]).map((x) => ({ id: s(x.id), fromStep: s(x.from_step) as WeighStep, toStep: s(x.to_step) as WeighStep, diffKg: n(x.diff_kg),
          classification: s(x.classification) as ExceptionClass, note: ns(x.note), evidencePath: ns(x.evidence_path), recoveredPaise: n(x.recovered_paise),
          version: n(x.version), supersedesId: ns(x.supersedes_id), createdAt: s(x.created_at) })),
        costs: (r.costs as Row[]).map((c) => ({ id: s(c.id), kind: s(c.kind) as CostKind, amountPaise: n(c.amount_paise), projected: !!c.projected, note: ns(c.note) })),
      };
    },
    recordWeighment: (man, w, key) =>
      rpc(sb, 'record_weighment', { p_idempotency_key: key, p_payload: { manifest_id: man, step: w.step, kg: w.kg, source: w.source, ticket_no: w.ticketNo,
        party: w.party, supersedes_id: w.supersedesId } }),
    recordException: (man, x, key) =>
      rpc(sb, 'record_exception', { p_idempotency_key: key, p_payload: { manifest_id: man, from_step: x.fromStep, to_step: x.toStep, diff_kg: x.diffKg,
        classification: x.classification, note: x.note, evidence_path: x.evidencePath, recovered_paise: x.recoveredPaise, supersedes_id: x.supersedesId } }),
    setBuyerDeduction: (man, paise) => rpc(sb, 'set_buyer_deduction', { p_manifest: man, p_paise: paise }),
    addCost: (pool, c, key) =>
      rpc(sb, 'add_load_cost', { p_idempotency_key: key, p_payload: { pool_id: pool, kind: c.kind, amount_paise: c.amountPaise, projected: c.projected, note: c.note } }),
    closePool: (id) => rpc(sb, 'close_pool', { p_pool: id }),
    shareWeighment: (id) => rpc<string>(sb, 'share_weighment', { p_observation: id }),
    async settlements() {
      return (await rpc<Row[]>(sb, 'my_settlements')).map((r) => ({
        id: s(r.id), poolId: s(r.pool_id), gradeCode: s(r.grade_code), partyName: s(r.party_name), side: s(r.side) as 'receivable',
        amountPaise: n(r.amount_paise), paidPaise: n(r.paid_paise), duePaise: n(r.due_paise), dueDate: s(r.due_date), disputedPaise: n(r.disputed_paise),
        disputeNote: ns(r.dispute_note), state: s(r.state) as Settlement['state'], sample: !!r.sample,
        payments: ((r.payments as Row[]) ?? []).map((x) => ({ amountPaise: n(x.amount_paise), reference: ns(x.reference), paidAt: s(x.paid_at) })),
      }));
    },
    recordSettlementPayment: (id, amount, ref, key) =>
      rpc<string>(sb, 'record_settlement_payment', { p_idempotency_key: key, p_payload: { obligation_id: id, amount_paise: amount, reference: ref } }),
    setSettlementDispute: (id, paise, note) => rpc(sb, 'set_settlement_dispute', { p_obligation: id, p_disputed_paise: paise, p_note: note }),
    async team() {
      const r = await rpc<Row>(sb, 'list_team');
      return {
        seats: n(r.seats),
        members: (r.members as Row[]).map((m) => ({ userId: s(m.user_id), role: s(m.role) as MembershipRole, phone: s(m.phone), joinedAt: s(m.joined_at) })),
        invites: (r.invites as Row[]).map((i) => ({ id: s(i.id), phone: s(i.phone), role: s(i.role) as MembershipRole, expiresAt: s(i.expires_at) })),
      };
    },
    inviteMember: (phone, role) => rpc<string>(sb, 'invite_member', { p_phone: phone, p_role: role }),
    removeMember: (id) => rpc(sb, 'remove_member', { p_user: id }),
    async subscription() {
      const r = await rpc<Row>(sb, 'my_subscription');
      const sub = r.subscription as Row | null;
      return {
        subscription: sub ? { planCode: s(sub.plan_code), status: s(sub.status), currentPeriodEnd: s(sub.current_period_end), cancelAtPeriodEnd: !!sub.cancel_at_period_end } : null,
        pilotUsed: !!r.pilot_used,
        entitlements: (r.entitlements as ModuleKey[]) ?? [],
        plans: (r.plans as Row[]).map((p) => ({ code: s(p.code), name: s(p.name), pricePaise: n(p.price_paise), billingInterval: s(p.billing_interval) as 'month',
          durationDays: nn(p.duration_days), maxUsers: n(p.max_users), maxWarehouses: n(p.max_warehouses) })),
        payments: (r.payments as Row[]).map((p) => ({ planCode: s(p.plan_code), amountPaise: n(p.amount_paise), paidAt: s(p.paid_at), invoiceUrl: ns(p.invoice_url) })),
      };
    },
  };
}
