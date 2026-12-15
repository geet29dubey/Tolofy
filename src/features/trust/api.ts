import type { SupabaseClient } from '@supabase/supabase-js';
import type { IdType, Verification, VerificationStatus, Dispute, DisputeEvent, DisputeThread, PublicWeighment, RateCell, ReputationCard, ReputationShare, SharedReputation } from './types';

/** Trust features that are not Trader-only: disputes, reputation, aggregate rates, and the counterparty's link actions. */
export interface TrustApi {
  readonly isSample: boolean;
  myDisputes(): Promise<Dispute[]>;
  ownerAction(disputeId: string, action: 'respond' | 'evidence' | 'resolve', note: string, evidencePath: string | null, resolution?: 'accepted' | 'rejected' | 'corrected'): Promise<void>;
  /** Counterparty, holding only the receipt or weighment link. */
  counterpartyAction(token: string, action: 'evidence' | 'withdraw', note: string): Promise<void>;
  publicWeighment(token: string): Promise<PublicWeighment | null>;
  acknowledgeWeighment(token: string, action: 'confirmed' | 'disputed', theirKg: number | null, note: string | null): Promise<void>;
  myReputation(days?: number): Promise<ReputationCard & { shares: ReputationShare[] }>;
  shareReputation(days: number, validDays: number): Promise<string>;
  revokeReputation(id: string): Promise<void>;
  sharedReputation(token: string): Promise<SharedReputation | null>;
  rates(gradeCode: string, months?: number): Promise<RateCell[]>;
  /** Latest ID check per kind for the caller's business. */
  myVerifications(): Promise<Verification[]>;
  submitVerification(p: { idType: IdType; frontPath: string; backPath: string | null }): Promise<string>;
}

export const toVerification = (r: Row): Verification => ({ id: s(r.id), kind: s(r.kind), status: s(r.status) as VerificationStatus,
  idType: ns(r.id_type) as IdType | null, submittedAt: s(r.submitted_at), reviewedAt: ns(r.reviewed_at), reviewNote: ns(r.review_note) });

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => (v == null ? '' : String(v));
const ns = (v: unknown) => (v == null ? null : String(v));
const nn = (v: unknown) => (v == null ? null : Number(v));

async function rpc<T>(sb: SupabaseClient, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code, hint: error.hint });
  return data as T;
}

const toEvents = (rows: unknown): DisputeEvent[] =>
  ((rows as Row[]) ?? []).map((e) => ({ actor: s(e.actor) as 'owner', kind: s(e.kind) as 'raised', note: ns(e.note), evidencePath: ns(e.evidence_path),
    hasEvidence: !!e.has_evidence || !!e.evidence_path, at: s(e.at) }));

export const toThread = (r: unknown): DisputeThread | null => {
  if (!r) return null;
  const d = r as Row;
  return { id: s(d.id), status: s(d.status) as DisputeThread['status'], resolution: ns(d.resolution) as DisputeThread['resolution'],
    resolutionNote: ns(d.resolution_note), events: toEvents(d.events) };
};

const toCard = (r: Row): ReputationCard => ({
  periodDays: n(r.period_days), confirmedReceipts: n(r.confirmed_receipts), confirmedWeighments: n(r.confirmed_weighments),
  selfReportedEntries: n(r.self_reported_entries), settlementsDue: n(r.settlements_due), settlementsOnTime: n(r.settlements_on_time),
  disputesTotal: n(r.disputes_total), disputesResolved: n(r.disputes_resolved), loads: n(r.loads), avgLoadVariancePct: nn(r.avg_load_variance_pct),
});

export function supabaseTrustApi(sb: SupabaseClient): TrustApi {
  return {
    isSample: false,
    myVerifications: async () => ((await rpc<Row[]>(sb, 'my_verifications')) ?? []).map(toVerification),
    submitVerification: (p) => rpc<string>(sb, 'submit_verification', { p_payload: { id_type: p.idType, front_path: p.frontPath, back_path: p.backPath } }),
    async myDisputes() {
      return (await rpc<Row[]>(sb, 'my_disputes')).map((d) => ({
        id: s(d.id), subjectType: s(d.subject_type) as Dispute['subjectType'], subjectId: s(d.subject_id), raisedBy: s(d.raised_by) as 'owner',
        counterpartyName: ns(d.counterparty_name), status: s(d.status) as Dispute['status'], disputedKg: nn(d.disputed_kg), disputedPaise: nn(d.disputed_paise),
        reason: ns(d.reason), resolution: ns(d.resolution) as Dispute['resolution'], resolutionNote: ns(d.resolution_note), createdAt: s(d.created_at),
        receiptToken: ns(d.receipt_token), events: toEvents(d.events),
      }));
    },
    ownerAction: (id, action, note, evidence, resolution) =>
      rpc(sb, 'owner_dispute_action', { p_dispute: id, p_action: action, p_note: note, p_evidence: evidence, p_resolution: resolution ?? null }),
    counterpartyAction: (token, action, note) => rpc(sb, 'counterparty_dispute_action', { p_token: token, p_action: action, p_note: note }),
    async publicWeighment(token) {
      const r = await rpc<Row | null>(sb, 'get_public_weighment', { p_token: token });
      if (!r) return null;
      return { token: s(r.token), businessName: s(r.business_name), step: s(r.step), kg: n(r.kg), source: s(r.source), ticketNo: ns(r.ticket_no),
        observedAt: s(r.observed_at), version: n(r.version), gradeCode: s(r.grade_code), gradeName: s(r.grade_name_en), vehicleNo: s(r.vehicle_no),
        supersededByKg: nn(r.superseded_by_kg), counterpartyStatus: s(r.counterparty_status) as 'pending', counterpartyKg: nn(r.counterparty_kg),
        dispute: toThread(r.dispute), sample: !!r.sample };
    },
    acknowledgeWeighment: (token, action, kg, note) => rpc(sb, 'acknowledge_weighment', { p_token: token, p_action: action, p_their_kg: kg, p_note: note }),
    async myReputation(days = 180) {
      const r = await rpc<Row>(sb, 'my_reputation', { p_days: days });
      return { ...toCard(r), shares: ((r.shares as Row[]) ?? []).map((x) => ({ id: s(x.id), token: s(x.token), expiresAt: s(x.expires_at), revokedAt: ns(x.revoked_at), createdAt: s(x.created_at) })) };
    },
    shareReputation: (days, valid) => rpc<string>(sb, 'share_reputation', { p_days: days, p_valid_days: valid }),
    revokeReputation: (id) => rpc(sb, 'revoke_reputation', { p_id: id }),
    async sharedReputation(token) {
      const r = await rpc<Row | null>(sb, 'get_shared_reputation', { p_token: token });
      return r ? { ...toCard(r), businessName: s(r.business_name), area: s(r.area), sharedAt: s(r.shared_at), expiresAt: s(r.expires_at) } : null;
    },
    async rates(grade, months = 6) {
      return (await rpc<Row[]>(sb, 'market_rate_aggregates', { p_grade: grade, p_months: months })).map((c) =>
        c.suppressed
          ? { month: s(c.month), region: s(c.region), direction: s(c.direction) as 'sell', suppressed: true as const }
          : { month: s(c.month), region: s(c.region), direction: s(c.direction) as 'sell', suppressed: false as const, n: n(c.n), orgs: n(c.orgs),
              p10Paise: n(c.p10_paise), medianPaise: n(c.median_paise), p90Paise: n(c.p90_paise) });
    },
  };
}
