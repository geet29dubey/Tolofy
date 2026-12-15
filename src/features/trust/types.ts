export type DisputeStatus = 'raised' | 'evidence_added' | 'responded' | 'resolved' | 'withdrawn';

export interface DisputeEvent {
  actor: 'owner' | 'counterparty';
  kind: 'raised' | 'evidence' | 'response' | 'resolved' | 'withdrawn';
  note: string | null;
  evidencePath?: string | null;
  hasEvidence?: boolean;
  at: string;
}

export interface Dispute {
  id: string;
  subjectType: 'receipt' | 'weighment' | 'settlement' | 'pickup';
  subjectId: string;
  raisedBy: 'owner' | 'counterparty';
  counterpartyName: string | null;
  status: DisputeStatus;
  disputedKg: number | null;
  disputedPaise: number | null;
  reason: string | null;
  resolution: 'accepted' | 'rejected' | 'corrected' | null;
  resolutionNote: string | null;
  createdAt: string;
  receiptToken: string | null;
  events: DisputeEvent[];
}

export interface DisputeThread {
  id: string;
  status: DisputeStatus;
  resolution: Dispute['resolution'];
  resolutionNote: string | null;
  events: DisputeEvent[];
}

export interface ReputationCard {
  periodDays: number;
  confirmedReceipts: number;
  confirmedWeighments: number;
  selfReportedEntries: number;
  settlementsDue: number;
  settlementsOnTime: number;
  disputesTotal: number;
  disputesResolved: number;
  loads: number;
  avgLoadVariancePct: number | null;
}

export interface SharedReputation extends ReputationCard {
  businessName: string;
  area: string;
  sharedAt: string;
  expiresAt: string;
  sample?: boolean;
}

export interface ReputationShare {
  id: string;
  token: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export type RateCell =
  | { month: string; region: string; direction: 'buy' | 'sell'; suppressed: true }
  | { month: string; region: string; direction: 'buy' | 'sell'; suppressed: false; n: number; orgs: number; p10Paise: number; medianPaise: number; p90Paise: number };

export interface Settlement {
  id: string;
  poolId: string;
  gradeCode: string;
  partyName: string;
  side: 'receivable' | 'payable';
  amountPaise: number;
  paidPaise: number;
  duePaise: number;
  dueDate: string;
  disputedPaise: number;
  disputeNote: string | null;
  state: 'pending' | 'partially_paid' | 'paid' | 'overdue' | 'disputed';
  sample: boolean;
  payments: { amountPaise: number; reference: string | null; paidAt: string }[];
}

export interface PublicWeighment {
  token: string;
  businessName: string;
  step: string;
  kg: number;
  source: string;
  ticketNo: string | null;
  observedAt: string;
  version: number;
  gradeCode: string;
  gradeName: string;
  vehicleNo: string;
  supersededByKg: number | null;
  counterpartyStatus: 'pending' | 'confirmed' | 'disputed';
  counterpartyKg: number | null;
  dispute: DisputeThread | null;
  sample: boolean;
}

/** Same thresholds as the server: a cell needs ≥10 observations from ≥5 businesses. */
export const MIN_OBSERVATIONS = 10;
export const MIN_ORGS = 5;

export function suppressCell(c: { month: string; region: string; direction: 'buy' | 'sell'; n: number; orgs: number; p10Paise: number; medianPaise: number; p90Paise: number }): RateCell {
  if (c.n >= MIN_OBSERVATIONS && c.orgs >= MIN_ORGS) return { ...c, suppressed: false };
  return { month: c.month, region: c.region, direction: c.direction, suppressed: true };
}

export type IdType = 'aadhaar_masked' | 'pan' | 'voter_id' | 'driving_licence';
export const ID_TYPES: IdType[] = ['aadhaar_masked', 'pan', 'voter_id', 'driving_licence'];
export type VerificationStatus = 'submitted' | 'approved' | 'rejected';

/** The latest ID check for the business. Photos are never sent back; staff view them in the dashboard. */
export interface Verification {
  id: string;
  kind: string;
  status: VerificationStatus;
  idType: IdType | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
}
