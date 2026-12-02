import { WEIGH_STEPS } from './types';
import type { Allocation, CostKind, LoadCost, Observation } from './types';
import { latestVersions } from './reconcile';

export interface ProfitView {
  kg: number;
  buyerProceedsPaise: number;
  supplierPaymentsPaise: number;
  costsPaise: Record<CostKind, number>;
  totalCostsPaise: number;
  contributionPaise: number;
  contributionPerKgPaise: number;
  /** Buyer rate at which contribution is zero, per kg sold. */
  breakEvenRatePaise: number | null;
}

const COST_KINDS: CostKind[] = ['pickup', 'freight', 'sorting', 'weighment', 'other'];

function sumCosts(costs: readonly LoadCost[], projected: boolean): Record<CostKind, number> {
  const out = Object.fromEntries(COST_KINDS.map((k) => [k, 0])) as Record<CostKind, number>;
  for (const c of costs) if (c.projected === projected) out[c.kind] += c.amountPaise;
  return out;
}

const mul = (kg: number, ratePaise: number) => Math.round(kg * ratePaise);

function view(kg: number, proceeds: number, supplier: number, costs: Record<CostKind, number>): ProfitView {
  const total = Object.values(costs).reduce((a, b) => a + b, 0);
  const contribution = proceeds - supplier - total;
  return {
    kg,
    buyerProceedsPaise: proceeds,
    supplierPaymentsPaise: supplier,
    costsPaise: costs,
    totalCostsPaise: total,
    contributionPaise: contribution,
    contributionPerKgPaise: kg > 0 ? Math.round(contribution / kg) : 0,
    breakEvenRatePaise: kg > 0 ? Math.ceil((supplier + total) / kg) : null,
  };
}

/**
 * Profit per load = buyer proceeds − supplier payments − pickup − freight − sorting − weighment (− other).
 * Projected: reserved kg at the buyer rate, projected costs.
 * Actual: accepted kg at the buyer rate minus buyer deductions; supplier payments scaled to the
 * supplier-receipt weight when recorded; actual costs.
 */
export function loadProfit(input: {
  allocations: readonly Allocation[];
  buyerRatePaise: number | null;
  buyerDeductionPaise: number;
  observations: readonly Observation[];
  costs: readonly LoadCost[];
}): { projected: ProfitView; actual: ProfitView | null } {
  const reservedKg = input.allocations.reduce((a, l) => a + l.kg, 0);
  const supplierPlanned = input.allocations.reduce((a, l) => a + mul(l.kg, l.ratePaise), 0);
  const rate = input.buyerRatePaise ?? 0;
  const projected = view(reservedKg, mul(reservedKg, rate), supplierPlanned, sumCosts(input.costs, true));

  const cur = latestVersions(input.observations);
  const at = (s: (typeof WEIGH_STEPS)[number]) => cur.find((o) => o.step === s)?.kg ?? null;
  const accepted = at('accepted');
  if (accepted === null) return { projected, actual: null };
  const receipt = at('supplier_receipt');
  const supplierActual = receipt !== null && reservedKg > 0 ? Math.round((supplierPlanned * receipt) / reservedKg) : supplierPlanned;
  const proceeds = Math.max(0, mul(accepted, rate) - input.buyerDeductionPaise);
  return { projected, actual: view(accepted, proceeds, supplierActual, sumCosts(input.costs, false)) };
}
