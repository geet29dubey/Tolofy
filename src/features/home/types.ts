/** Same list as the server's pickup_state (see pickupTransitions.json). */
export type PickupState =
  | 'requested' | 'assigned' | 'confirmed' | 'en_route' | 'weighed' | 'completed' | 'no_show' | 'cancelled' | 'disputed';

export interface PickupItem {
  id: string;
  gradeCode: string;
  estKg: number;
  actualKg: number | null;
  ratePaise: number | null;
  deductionPaise: number;
  deductionReason: string | null;
}

export interface CollectorIdentity {
  orgId: string;
  displayName: string;
  partnerId: string;
  photoPath: string | null;
  verified: string[];
  confirmedReceipts: number;
  rating: number | null;
  reviews: number;
}

/** The collector as the household sees it: public fields only; the number stays masked. */
export interface AssignedCollector extends CollectorIdentity {
  phoneMasked: string | null;
  kept: boolean;
  completedTogether: number;
}

export interface Slot {
  slotId: string;
  date: string;
  windowStart: string;
  windowEnd: string;
  spotsLeft: number;
}

export interface PickupEvent {
  to: PickupState;
  actor: 'household' | 'collector' | 'system';
  note: string | null;
  at: string;
}

export interface Pickup {
  id: string;
  state: PickupState;
  pincode: string;
  locality: string;
  windowStart: string | null;
  windowEnd: string | null;
  slotId: string | null;
  slotDate: string | null;
  assignedAt: string | null;
  confirmedAt: string | null;
  /** Waiting on the waitlist: nobody qualified for the slot yet. */
  waitlisted: boolean;
  /** Both sides: whether the other side's number can be fetched right now (confirmed and near the window). */
  phoneAvailable: boolean;
  notes: string | null;
  createdAt: string;
  codeVerified: boolean;
  societyDrive: { societyName: string; startsAt: string; endsAt: string } | null;
  items: PickupItem[];
  totalPaise: number;
  paidPaise: number | null;
  paymentMode: 'cash' | 'upi' | null;
  paymentRef: string | null;
  receipt: { receiptNo: string; totalPaise: number; paidPaise: number; paymentMode: string; paymentRef: string | null; createdAt: string } | null;
  events: PickupEvent[];
  sample?: boolean;
  // household view
  verifyCode?: string | null;
  collector?: AssignedCollector | null;
  canKeep?: boolean;
  canRequestDifferent?: boolean;
  canReportNoShow?: boolean;
  reviewed?: boolean;
  // collector view: address and pin only once the collector has accepted
  householdName?: string;
  phoneMasked?: string | null;
  address?: string;
  pin?: { lat: number; lng: number } | null;
}

export type PayoutMode = 'cash' | 'upi' | 'either';
export const PAYOUT_MODES: PayoutMode[] = ['either', 'cash', 'upi'];

export interface HouseholdAddress {
  id: string;
  label: string;
  address: string;
  pincode: string;
  locality: string;
  pin: { lat: number; lng: number } | null;
  /** A pickup in progress uses it: it cannot be edited or removed until that pickup ends. */
  busy: boolean;
}

export interface AddressInput {
  label?: string | null;
  address: string;
  pincode: string;
  locality: string;
  pin?: { lat: number; lng: number } | null;
}

export interface HouseholdMe {
  id: string;
  displayName: string;
  repeatReminderDays: number | null;
  materials: string[];
  /** How they like to be paid at the door. 'either' lets the collector choose. */
  payoutMode: PayoutMode;
  /** Their own UPI ID; the assigned collector sees it only once on the way. */
  upiId: string | null;
  addresses: HouseholdAddress[];
  /** Linked by partner ID or a collector's invite link: gets a preference bonus, never a guarantee. */
  myKabadiwala: CollectorIdentity | null;
  keptCollector: CollectorIdentity | null;
}

/** One row of the household rate list. Indicative only; the rate is agreed at the door after weighing. */
export interface HouseholdRate {
  gradeCode: string;
  materialCode: string;
  /** Rate my Kabadiwala publishes on a live storefront, if any. */
  kabadiwalaRatePaise: number | null;
  /** What collectors near me paid in the last three completed months; null when there is too little data. */
  local: { lowPaise: number; medianPaise: number; highPaise: number } | null;
  sample?: boolean;
}

export interface SocietyDrive {
  id: string;
  societyName: string;
  pincode?: string;
  locality: string;
  startsAt: string;
  endsAt: string;
  collector?: CollectorIdentity | null;
}

export interface ServiceZone {
  id: string;
  name: string;
  city: string;
  pincodes: string[];
}

export interface CollectorHomeMe {
  profile: (CollectorIdentity & { accepts: boolean }) | null;
  pincodes: string[];
  zones: { id: string; name: string }[];
  /** Has an approved verification; only verified collectors are assigned pickups. */
  verified: boolean;
  drives: SocietyDrive[];
  reviews: { rating: number; comment: string | null; at: string }[];
}

export type DifferentReason = 'timing' | 'behaviour' | 'weighing' | 'language' | 'other';
export const DIFFERENT_REASONS: DifferentReason[] = ['timing', 'behaviour', 'weighing', 'language', 'other'];
