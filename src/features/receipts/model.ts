import { entryTotals } from '@/features/ledger/compute';
import type { Deduction, Direction, LedgerEntry, Payment, ReceiptStatus } from '@/features/ledger/types';

/** Everything printed on a receipt. Built from a local entry or from the public receipt API. */
export interface ReceiptData {
  businessName: string;
  counterpartyName: string;
  direction: Direction;
  gradeCode: string;
  gradeName?: string;
  weightTenths: number;
  netWeightTenths: number;
  ratePaise: number;
  grossPaise: number;
  deductions: Deduction[];
  netPaise: number;
  paidPaise: number | null;
  paymentRef: string | null;
  occurredAt: string;
  version: number;
  sample: boolean;
  status: ReceiptStatus;
}

export function receiptFromEntry(e: LedgerEntry, businessName: string, payments: Payment[] = []): ReceiptData {
  const t = entryTotals(e, payments);
  return {
    businessName,
    counterpartyName: e.counterpartyName,
    direction: e.direction,
    gradeCode: e.gradeCode,
    weightTenths: e.weightTenths,
    netWeightTenths: t.netWeightTenths,
    ratePaise: e.ratePaise,
    grossPaise: t.grossPaise,
    deductions: e.deductions,
    netPaise: t.netPaise,
    paidPaise: t.paidPaise,
    paymentRef: e.paymentRef,
    occurredAt: e.occurredAt,
    version: e.version,
    sample: e.sample,
    status: e.receiptStatus,
  };
}

/** Shape returned by public.get_public_receipt(token). */
export interface PublicReceiptJson {
  token: string;
  business_name: string;
  direction: Direction;
  counterparty_name: string;
  grade_code: string;
  grade_name_en: string;
  grade_name_hi: string;
  weight_kg: number;
  net_weight_kg: number;
  rate_paise: number;
  net_paise: number;
  deductions: { kind: 'weight' | 'amount'; reason: Deduction['reason']; value: number }[];
  payment_mode: string;
  payment_ref: string | null;
  occurred_at: string;
  version: number;
  sample: boolean;
  counterparty_status: 'pending' | 'confirmed' | 'disputed';
}

export function receiptFromPublic(j: PublicReceiptJson, lang: 'hi' | 'en'): ReceiptData {
  const deductions: Deduction[] = j.deductions.map((d) => ({
    kind: d.kind,
    reason: d.reason,
    value: d.kind === 'weight' ? Math.round(Number(d.value) * 10) : Number(d.value),
  }));
  const netWeightTenths = Math.round(Number(j.net_weight_kg) * 10);
  return {
    businessName: j.business_name,
    counterpartyName: j.counterparty_name,
    direction: j.direction,
    gradeCode: j.grade_code,
    gradeName: lang === 'hi' ? j.grade_name_hi : j.grade_name_en,
    weightTenths: Math.round(Number(j.weight_kg) * 10),
    netWeightTenths,
    ratePaise: j.rate_paise,
    grossPaise: Math.round((netWeightTenths * j.rate_paise) / 10),
    deductions,
    netPaise: Number(j.net_paise),
    paidPaise: null,
    paymentRef: j.payment_ref,
    occurredAt: j.occurred_at,
    version: j.version,
    sample: j.sample,
    status: j.counterparty_status === 'pending' ? 'private' : j.counterparty_status,
  };
}
