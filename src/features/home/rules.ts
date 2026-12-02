import { activeMaterials } from '@/features/catalogue/seed';
import type { PickupItem, PickupState } from './types';

/** Ordinary dry recyclables a household may book. The server checks the same rule (eligibility_rules.household_allowed). */
export const HOUSEHOLD_ALLOWED_GRADES: string[] = activeMaterials().flatMap((m) => m.grades.map((g) => g.id));

/** Never picked up from homes. Shown in the booking screen with the reason, and refused by the server. */
export const BLOCKED_ITEMS = [
  { key: 'batteries', icon: 'battery-dead-outline' },
  { key: 'e_waste', icon: 'phone-portrait-outline' },
  { key: 'hazardous', icon: 'warning-outline' },
  { key: 'medical', icon: 'medkit-outline' },
] as const;

export const itemNetPaise = (i: Pick<PickupItem, 'actualKg' | 'ratePaise' | 'deductionPaise'>): number =>
  Math.max(0, Math.round((i.actualKg ?? 0) * (i.ratePaise ?? 0)) - i.deductionPaise);

export const pickupTotalPaise = (items: readonly Pick<PickupItem, 'actualKg' | 'ratePaise' | 'deductionPaise'>[]): number =>
  items.reduce((a, i) => a + itemNetPaise(i), 0);

/** Same transitions as the server (private.pickup_can) and backend PICKUP machine. */
const NEXT: Record<PickupState, PickupState[]> = {
  requested: ['accepted', 'cancelled', 'rejected'],
  accepted: ['scheduled', 'cancelled'],
  scheduled: ['weighed', 'missed', 'cancelled'],
  missed: ['scheduled', 'cancelled'],
  weighed: ['customer_accepted', 'rejected', 'disputed'],
  customer_accepted: ['payment_confirmed', 'disputed'],
  payment_confirmed: ['closed', 'disputed'],
  disputed: ['customer_accepted', 'payment_confirmed', 'closed', 'cancelled'],
  closed: [],
  cancelled: [],
  rejected: [],
};
export const pickupCan = (from: PickupState, to: PickupState) => NEXT[from].includes(to);

export type HouseholdAction = 'cancel' | 'accept_weights' | 'decline_weights' | 'confirm_payment' | 'dispute';
export type CollectorAction = 'accept' | 'schedule' | 'missed' | 'cancel' | 'verify_code' | 'submit_weights' | 'record_payment';

export function householdActions(state: PickupState, paymentRecorded: boolean): HouseholdAction[] {
  const out: HouseholdAction[] = [];
  if (pickupCan(state, 'cancelled') && ['requested', 'accepted', 'scheduled', 'missed'].includes(state)) out.push('cancel');
  if (state === 'weighed') out.push('accept_weights', 'decline_weights');
  if (state === 'customer_accepted' && paymentRecorded) out.push('confirm_payment');
  if (pickupCan(state, 'disputed')) out.push('dispute');
  return out;
}

export function collectorActions(state: PickupState, codeVerified: boolean, paymentRecorded: boolean): CollectorAction[] {
  if (state === 'requested') return ['accept'];
  if (state === 'accepted') return ['schedule', 'cancel'];
  if (state === 'missed') return ['schedule', 'cancel'];
  if (state === 'scheduled') return codeVerified ? ['submit_weights', 'missed'] : ['verify_code', 'missed', 'cancel'];
  if (state === 'customer_accepted' && !paymentRecorded) return ['record_payment'];
  return [];
}

/** Steps shown on the household's timeline. */
export const TIMELINE: PickupState[] = ['requested', 'accepted', 'scheduled', 'weighed', 'customer_accepted', 'closed'];
