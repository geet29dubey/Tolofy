import { activeMaterials } from '@/features/catalogue/seed';
import machine from './pickupTransitions.json';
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

/**
 * Allowed status changes. The server enforces them (public.pickup_transitions); this is a copy for the
 * sample mode and for deciding which buttons to show. backend/tests/test_pickup_pg.py keeps the copies equal.
 */
const NEXT = machine.transitions as Record<PickupState, PickupState[]>;
export const PICKUP_STATES = Object.keys(NEXT) as PickupState[];
export const pickupCan = (from: PickupState, to: PickupState) => NEXT[from].includes(to);

export type HouseholdAction = 'cancel' | 'confirm' | 'dispute';
export type CollectorAction = 'start' | 'cancel' | 'household_absent' | 'verify_code' | 'submit_weights' | 'record_payment';

export function householdActions(state: PickupState, paymentRecorded: boolean): HouseholdAction[] {
  const out: HouseholdAction[] = [];
  if (state === 'weighed' && paymentRecorded) out.push('confirm');
  if (pickupCan(state, 'disputed')) out.push('dispute');
  if (['requested', 'assigned', 'confirmed'].includes(state)) out.push('cancel');
  return out;
}

/** 'accept' and 'decline' answer an assignment; the rest are steps at the door. */
export function collectorActions(state: PickupState, codeVerified: boolean, paymentRecorded: boolean, windowStarted: boolean): (CollectorAction | 'accept' | 'decline')[] {
  if (state === 'assigned') return ['accept', 'decline'];
  if (state === 'confirmed') return windowStarted ? ['start', 'household_absent', 'cancel'] : ['start', 'cancel'];
  if (state === 'en_route') return codeVerified ? ['submit_weights', 'household_absent'] : ['verify_code', 'household_absent'];
  if (state === 'weighed' && !paymentRecorded) return ['record_payment'];
  return [];
}

/** Steps shown on the household's progress bar. */
export const TIMELINE: PickupState[] = ['requested', 'assigned', 'confirmed', 'en_route', 'weighed', 'completed'];

/** Every status has an icon as well as a word, so colour is never the only signal. */
export const STATE_ICON: Record<PickupState, string> = {
  requested: 'hourglass-outline', assigned: 'person-outline', confirmed: 'checkmark-circle-outline', en_route: 'bicycle-outline',
  weighed: 'scale-outline', completed: 'checkmark-done-circle', no_show: 'alert-circle-outline', cancelled: 'close-circle-outline', disputed: 'flag-outline',
};
export const STATE_TONE: Record<PickupState, 'verified' | 'pending' | 'dispute' | 'private'> = {
  requested: 'pending', assigned: 'pending', confirmed: 'verified', en_route: 'verified', weighed: 'pending', completed: 'verified',
  no_show: 'dispute', cancelled: 'private', disputed: 'dispute',
};
