import { WEIGH_STEPS, type Observation, type ReconException, type WeighStep } from './types';

/** Latest version of each chain (nothing supersedes it). */
export function latestVersions<T extends { id: string; supersedesId: string | null }>(rows: readonly T[]): T[] {
  const superseded = new Set(rows.map((r) => r.supersedesId).filter((x): x is string => !!x));
  return rows.filter((r) => !superseded.has(r.id));
}

export interface StepView {
  step: WeighStep;
  kg: number | null;
  current: Observation | null;
  history: Observation[]; // older versions, newest first
  /** Difference from the previous step that has a weight (negative = loss). */
  diffKg: number | null;
  diffPct: number | null;
  /** Part of diffKg already explained by classified exceptions. */
  explainedKg: number;
  unexplainedKg: number;
  exceptions: ReconException[];
}

/**
 * Builds the reconciliation stepper: Supplier receipt → Warehouse intake → Dispatch →
 * Buyer received → Accepted, with kg at each step, the difference from the previous
 * weighed step, and how much of it is classified.
 */
export function reconcile(observations: readonly Observation[], exceptions: readonly ReconException[]): StepView[] {
  const current = latestVersions(observations);
  const currentEx = latestVersions(exceptions);
  let prev: number | null = null;
  return WEIGH_STEPS.map((step) => {
    const cur = current.find((o) => o.step === step) ?? null;
    const history = observations.filter((o) => o.step === step && o.id !== cur?.id).sort((a, b) => b.version - a.version);
    const kg = cur?.kg ?? null;
    const diffKg = kg !== null && prev !== null ? round1(kg - prev) : null;
    const ex = currentEx.filter((e) => e.toStep === step);
    const explainedKg = round1(ex.reduce((a, e) => a + e.diffKg, 0));
    const view: StepView = {
      step,
      kg,
      current: cur,
      history,
      diffKg,
      diffPct: diffKg !== null && prev ? round1((diffKg / prev) * 100) : null,
      explainedKg,
      unexplainedKg: diffKg !== null ? round1(diffKg - explainedKg) : 0,
      exceptions: ex,
    };
    if (kg !== null) prev = kg;
    return view;
  });
}

export function totalLoss(steps: readonly StepView[]): { firstKg: number | null; lastKg: number | null; lossKg: number | null } {
  const weighed = steps.filter((s) => s.kg !== null);
  const firstKg = weighed[0]?.kg ?? null;
  const lastKg = weighed[weighed.length - 1]?.kg ?? null;
  return { firstKg, lastKg, lossKg: firstKg !== null && lastKg !== null ? round1(lastKg - firstKg) : null };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
