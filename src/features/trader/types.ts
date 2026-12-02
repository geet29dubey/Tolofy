export const WEIGH_STEPS = ['supplier_receipt', 'warehouse_intake', 'dispatch', 'buyer_received', 'accepted'] as const;
export type WeighStep = (typeof WEIGH_STEPS)[number];
export type ExceptionClass = 'warehouse' | 'transit' | 'quality_deduction' | 'other';
export type CostKind = 'pickup' | 'freight' | 'sorting' | 'weighment' | 'other';
export type PoolStatus = 'planning' | 'locked' | 'dispatched' | 'closed' | 'cancelled';

export interface PoolSummary {
  id: string;
  gradeCode: string;
  targetKg: number;
  status: PoolStatus;
  consolidationDate: string;
  buyerName: string | null;
  buyerRatePaise: number | null;
  buyerPaymentDays: number | null;
  requirementId: string | null;
  reservedKg: number;
  committedKg: number;
  invitedCount: number;
  manifestId: string | null;
  sample: boolean;
}

export interface Allocation {
  id: string;
  kind: 'own_stock' | 'commitment';
  supplierName: string;
  kg: number;
  ratePaise: number;
  gradeCode: string;
}

export interface Observation {
  id: string;
  step: WeighStep;
  kg: number;
  source: 'weighbridge' | 'scale' | 'manual';
  ticketNo: string | null;
  evidencePath: string | null;
  party: 'self' | 'supplier' | 'buyer' | 'transporter';
  observedAt: string;
  version: number;
  supersedesId: string | null;
  /** Two-sided: the other party confirms or disputes this reading through a link. */
  shareToken?: string | null;
  counterpartyStatus?: 'pending' | 'confirmed' | 'disputed';
  counterpartyKg?: number | null;
}

export interface ReconException {
  id: string;
  fromStep: WeighStep;
  toStep: WeighStep;
  diffKg: number;
  classification: ExceptionClass;
  note: string | null;
  evidencePath: string | null;
  recoveredPaise: number;
  version: number;
  supersedesId: string | null;
  createdAt: string;
}

export interface LoadCost {
  id: string;
  kind: CostKind;
  amountPaise: number;
  projected: boolean;
  note: string | null;
}

export interface Manifest {
  id: string;
  vehicleNo: string;
  driverName: string | null;
  buyerReconfirmedAt: string;
  buyerReconfirmNote: string | null;
  buyerDeductionPaise: number;
  dispatchedAt: string;
}

export interface LoadDetail {
  pool: Omit<PoolSummary, 'reservedKg' | 'committedKg' | 'invitedCount' | 'manifestId' | 'requirementId'>;
  allocations: Allocation[];
  manifest: Manifest | null;
  observations: Observation[];
  exceptions: ReconException[];
  costs: LoadCost[];
}

export interface PoolCandidates {
  commitments: { id: string; supplierName: string; committedKg: number; allocatedKg: number; ratePaise: number }[];
  ownStock: { gradeCode: string; availableKg: number; avgCostPaise: number }[];
}
