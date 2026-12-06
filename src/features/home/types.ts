export type PickupState =
  | 'requested' | 'accepted' | 'scheduled' | 'missed' | 'weighed' | 'customer_accepted' | 'payment_confirmed' | 'closed' | 'cancelled' | 'rejected' | 'disputed';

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
  scheduledFor: string | null;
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
  collector?: CollectorIdentity | null;
  reviewed?: boolean;
  // collector view (after acceptance only)
  householdName?: string;
  householdPhone?: string;
  address?: string;
}

export interface OpenPickup {
  id: string;
  pincode: string;
  locality: string;
  windowStart: string | null;
  windowEnd: string | null;
  createdAt: string;
  preferred: boolean;
  societyDrive: string | null;
  items: { gradeCode: string; estKg: number }[];
}

export interface HouseholdMe {
  id: string;
  displayName: string;
  repeatReminderDays: number | null;
  addresses: { id: string; label: string; address: string; pincode: string; locality: string }[];
  myKabadiwala: CollectorIdentity | null;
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

export interface CollectorHomeMe {
  profile: (CollectorIdentity & { accepts: boolean }) | null;
  pincodes: string[];
  drives: SocietyDrive[];
  reviews: { rating: number; comment: string | null; at: string }[];
}
