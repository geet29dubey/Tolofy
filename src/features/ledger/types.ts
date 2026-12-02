/**
 * Ledger domain types. Money is integer paise; weight is integer tenths of a kg
 * (38.5 kg = 385), so totals never suffer floating-point drift.
 */
export type Direction = 'buy' | 'sell';
export type PaymentMode = 'cash' | 'upi' | 'credit';
export type Channel = 'walk_in' | 'phone' | 'whatsapp';
export type SyncState = 'synced' | 'queued' | 'failed';
export type ReceiptStatus = 'private' | 'confirmed' | 'disputed';

export const DEDUCTION_REASONS = ['moisture', 'dust', 'contamination', 'freight', 'loading', 'other'] as const;
export type DeductionReason = (typeof DEDUCTION_REASONS)[number];

export interface Deduction {
  kind: 'weight' | 'amount';
  reason: DeductionReason;
  /** tenths of kg for weight, paise for amount */
  value: number;
}

export interface LedgerEntry {
  id: string; // client-generated UUID, also the idempotency key
  orgId: string | null;
  direction: Direction;
  customerId: string | null;
  counterpartyName: string;
  counterpartyPhone: string | null;
  gradeCode: string;
  weightTenths: number;
  ratePaise: number; // per kg
  deductions: Deduction[];
  paymentMode: PaymentMode;
  paidPaise: number; // paid at the time of the entry
  paymentRef: string | null;
  channel: Channel;
  occurredAt: string; // ISO
  dueDate: string | null; // ISO date for credit
  notes: string | null;
  version: number;
  supersedesId: string | null; // corrections are new versions
  voided: boolean;
  receiptToken: string;
  receiptStatus: ReceiptStatus;
  sample: boolean;
  syncState: SyncState;
  createdAt: string;
}

export interface Payment {
  id: string;
  entryId: string;
  amountPaise: number;
  mode: Exclude<PaymentMode, 'credit'>;
  ref: string | null;
  paidAt: string;
  syncState: SyncState;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  kind: 'supplier' | 'buyer' | 'both';
  notes: string | null;
  syncState: SyncState;
  createdAt: string;
}

/** Public QR storefront. Everything beyond the name is opt-in. */
export interface Storefront {
  id: string;
  slug: string;
  published: boolean;
  displayName: string;
  showMaterials: boolean;
  gradeCodes: string[];
  zones: string[];
  pickupDays: number[]; // 0 = Sunday
  showRates: boolean;
  rates: Record<string, number>; // grade code → paise per kg
  showPhone: boolean;
  phone: string | null;
  note: string | null;
  syncState: SyncState;
  updatedAt: string;
}
