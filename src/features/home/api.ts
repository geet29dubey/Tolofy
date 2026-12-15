import type { SupabaseClient } from '@supabase/supabase-js';
import type { AddressInput, AssignedCollector, PayoutMode, CollectorHomeMe, CollectorIdentity, DifferentReason, HouseholdMe, HouseholdRate, Pickup, ServiceZone, Slot, SocietyDrive } from './types';
import type { CollectorAction, HouseholdAction } from './rules';

export interface Booking {
  addressId?: string | null;
  slotId: string;
  date: string;
  items: { gradeCode: string; estKg: number; photoPath?: string | null }[];
  notes: string | null;
}

export interface HouseholdSetup {
  displayName: string;
  address: string;
  pincode: string;
  locality: string;
  pin?: { lat: number; lng: number } | null;
  materials?: string[];
}

/**
 * Tolofy Home. Households book slots and Tolofy assigns the collector; households never browse collectors.
 * Phone numbers are never part of pickup data: collectorPhone()/householdPhone() return them only when the
 * server allows (confirmed pickup, close to the arrival window).
 */
export interface HomeApi {
  readonly isSample: boolean;
  // household
  me(): Promise<HouseholdMe | null>;
  rateList(): Promise<HouseholdRate[]>;
  setup(p: HouseholdSetup): Promise<void>;
  updateProfile(p: { displayName?: string; materials?: string[]; payoutMode?: PayoutMode; upiId?: string | null }): Promise<void>;
  saveAddress(id: string | null, a: AddressInput): Promise<string>;
  removeAddress(id: string): Promise<void>;
  setKabadiwala(ref: string | null): Promise<void>;
  drives(pincode: string): Promise<SocietyDrive[]>;
  availableSlots(addressId?: string | null): Promise<Slot[]>;
  bookSlot(b: Booking, key: string): Promise<Pickup>;
  moveToSlot(id: string, slotId: string, date: string): Promise<Pickup>;
  joinDrive(p: { addressId?: string | null; societyDriveId: string; items: Booking['items']; notes: string | null }, key: string): Promise<string>;
  myPickups(): Promise<Pickup[]>;
  getPickup(id: string): Promise<Pickup>;
  collectorPhone(id: string): Promise<string>;
  setKeepCollector(orgId: string, keep: boolean): Promise<void>;
  requestDifferent(id: string, reason: DifferentReason, note: string | null): Promise<Pickup>;
  markNoShow(id: string, note: string | null): Promise<Pickup>;
  householdAction(id: string, action: HouseholdAction, note?: string | null): Promise<void>;
  review(id: string, rating: number, comment: string | null): Promise<void>;
  setReminder(days: number | null): Promise<void>;
  reportIncident(id: string, category: string, note: string): Promise<void>;
  invitePreview(token: string): Promise<CollectorIdentity>;
  redeemInvite(token: string): Promise<CollectorIdentity>;
  // collector
  collectorMe(): Promise<CollectorHomeMe>;
  serviceZones(): Promise<ServiceZone[]>;
  collectorSetup(p: { displayName: string; accepts: boolean; pincodes: string[]; zoneIds?: string[] }): Promise<string>;
  createDrive(p: { societyName: string; pincode: string; locality: string; startsAt: string; endsAt: string }): Promise<string>;
  myRoute(date?: string | null): Promise<Pickup[]>;
  assignedPickups(): Promise<Pickup[]>;
  respond(id: string, accept: boolean, reason: string | null): Promise<string>;
  collectorAction(id: string, action: CollectorAction, payload?: Record<string, unknown>): Promise<string>;
  householdPhone(id: string): Promise<string>;
  /** How the household at this stop likes to be paid; the UPI ID only once the collector is on the way. */
  stopPayment(id: string): Promise<{ payoutMode: PayoutMode; upiId: string | null }>;
  createInvite(): Promise<{ token: string; expiresAt: string }>;
}

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => (v == null ? '' : String(v));
const ns = (v: unknown) => (v == null ? null : String(v));
const nn = (v: unknown) => (v == null ? null : Number(v));
const pin = (v: unknown) => (v ? { lat: n((v as Row).lat), lng: n((v as Row).lng) } : null);

async function rpc<T>(sb: SupabaseClient, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code, hint: error.hint });
  return data as T;
}

export const toIdentity = (r: unknown): CollectorIdentity | null => {
  if (!r) return null;
  const c = r as Row;
  return { orgId: s(c.org_id), displayName: s(c.display_name), partnerId: s(c.partner_id), photoPath: ns(c.photo_path),
    verified: (c.verified as string[]) ?? [], confirmedReceipts: n(c.confirmed_receipts), rating: nn(c.rating), reviews: n(c.reviews) };
};

const toCollector = (r: unknown): AssignedCollector | null => {
  const id = toIdentity(r);
  if (!id) return null;
  const c = r as Row;
  return { ...id, phoneMasked: ns(c.phone_masked), kept: !!c.kept, completedTogether: n(c.completed_together) };
};

export const toPickup = (r: Row): Pickup => ({
  id: s(r.id), state: s(r.state) as Pickup['state'], pincode: s(r.pincode), locality: s(r.locality), windowStart: ns(r.window_start), windowEnd: ns(r.window_end),
  slotId: ns(r.slot_id), slotDate: ns(r.slot_date), assignedAt: ns(r.assigned_at), confirmedAt: ns(r.confirmed_at), waitlisted: !!r.waitlisted,
  phoneAvailable: !!r.phone_available, notes: ns(r.notes), createdAt: s(r.created_at), codeVerified: !!r.code_verified,
  societyDrive: r.society_drive ? { societyName: s((r.society_drive as Row).society_name), startsAt: s((r.society_drive as Row).starts_at), endsAt: s((r.society_drive as Row).ends_at) } : null,
  items: ((r.items as Row[]) ?? []).map((i) => ({ id: s(i.id), gradeCode: s(i.grade_code), estKg: n(i.est_kg), actualKg: nn(i.actual_kg), ratePaise: nn(i.rate_paise),
    deductionPaise: n(i.deduction_paise), deductionReason: ns(i.deduction_reason) })),
  totalPaise: n(r.total_paise), paidPaise: nn(r.paid_paise), paymentMode: ns(r.payment_mode) as Pickup['paymentMode'], paymentRef: ns(r.payment_ref),
  receipt: r.receipt ? { receiptNo: s((r.receipt as Row).receipt_no), totalPaise: n((r.receipt as Row).total_paise), paidPaise: n((r.receipt as Row).paid_paise),
    paymentMode: s((r.receipt as Row).payment_mode), paymentRef: ns((r.receipt as Row).payment_ref), createdAt: s((r.receipt as Row).created_at) } : null,
  events: ((r.events as Row[]) ?? []).map((e) => ({ to: s(e.to) as Pickup['state'], actor: s(e.actor) as 'household', note: ns(e.note), at: s(e.at) })),
  verifyCode: ns(r.verify_code), collector: toCollector(r.collector), reviewed: !!r.reviewed,
  canKeep: !!r.can_keep, canRequestDifferent: !!r.can_request_different, canReportNoShow: !!r.can_report_no_show,
  householdName: r.household_name ? s(r.household_name) : undefined, phoneMasked: ns(r.phone_masked),
  address: r.address ? s(r.address) : undefined, pin: pin(r.pin),
});

const items = (xs: Booking['items']) => xs.map((i) => ({ grade_code: i.gradeCode, est_kg: i.estKg, photo_path: i.photoPath ?? null }));

export function supabaseHomeApi(sb: SupabaseClient): HomeApi {
  return {
    isSample: false,
    async rateList() {
      const rows = await rpc<Row[]>(sb, 'household_rate_list');
      return rows.map((r) => {
        const l = r.local as Row | null;
        return { gradeCode: s(r.grade_code), materialCode: s(r.material_code), kabadiwalaRatePaise: nn(r.kabadiwala_rate_paise),
          local: l ? { lowPaise: n(l.low_paise), medianPaise: n(l.median_paise), highPaise: n(l.high_paise) } : null };
      });
    },
    async me() {
      try {
        const r = await rpc<Row>(sb, 'household_me');
        return { id: s(r.id), displayName: s(r.display_name), repeatReminderDays: nn(r.repeat_reminder_days), materials: (r.materials as string[]) ?? [],
          payoutMode: (ns(r.payout_mode) ?? 'either') as PayoutMode, upiId: ns(r.upi_id),
          addresses: ((r.addresses as Row[]) ?? []).map((a) => ({ id: s(a.id), label: s(a.label), address: s(a.address), pincode: s(a.pincode), locality: s(a.locality),
            pin: pin(a.pin), busy: !!a.busy })),
          myKabadiwala: toIdentity(r.my_kabadiwala), keptCollector: toIdentity(r.kept_collector) };
      } catch (e) {
        if ((e as { code?: string }).code === 'P0002') return null;
        throw e;
      }
    },
    setup: async (p) => {
      await rpc(sb, 'household_setup', { p_payload: { display_name: p.displayName, address: p.address, pincode: p.pincode, locality: p.locality,
        lat: p.pin?.lat ?? null, lng: p.pin?.lng ?? null, ...(p.materials ? { materials: p.materials } : {}) } });
    },
    updateProfile: async (p) => {
      const payload: Row = {};
      if (p.displayName !== undefined) payload.display_name = p.displayName;
      if (p.materials !== undefined) payload.materials = p.materials;
      if (p.payoutMode !== undefined) payload.payout_mode = p.payoutMode;
      if (p.upiId !== undefined) payload.upi_id = p.upiId;
      await rpc(sb, 'household_update_profile', { p_payload: payload });
    },
    saveAddress: (id, a) => rpc<string>(sb, 'household_save_address', { p_id: id, p_payload: { label: a.label ?? null, address: a.address, pincode: a.pincode,
      locality: a.locality, lat: a.pin?.lat ?? null, lng: a.pin?.lng ?? null } }),
    removeAddress: async (id) => { await rpc(sb, 'household_remove_address', { p_id: id }); },
    setKabadiwala: async (ref) => { await rpc(sb, 'set_my_kabadiwala', { p_ref: ref }); },
    async drives(pincode) {
      return ((await rpc<Row[]>(sb, 'list_society_drives', { p_pincode: pincode })) ?? []).map((d) => ({ id: s(d.id), societyName: s(d.society_name),
        locality: s(d.locality), startsAt: s(d.starts_at), endsAt: s(d.ends_at), collector: toIdentity(d.collector) }));
    },
    async availableSlots(addressId) {
      return (await rpc<Row[]>(sb, 'available_slots', { p_address: addressId ?? null })).map((r) => ({ slotId: s(r.slot_id), date: s(r.date),
        windowStart: s(r.window_start), windowEnd: s(r.window_end), spotsLeft: n(r.spots_left) }));
    },
    bookSlot: async (b, key) => toPickup(await rpc<Row>(sb, 'book_slot', { p_idempotency_key: key, p_payload: { address_id: b.addressId ?? null,
      slot_id: b.slotId, date: b.date, items: items(b.items), notes: b.notes } })),
    moveToSlot: async (id, slotId, date) => toPickup(await rpc<Row>(sb, 'move_to_slot', { p_id: id, p_slot: slotId, p_date: date })),
    joinDrive: (p, key) => rpc<string>(sb, 'request_pickup', { p_idempotency_key: key, p_payload: { address_id: p.addressId ?? null,
      society_drive_id: p.societyDriveId, items: items(p.items), notes: p.notes } }),
    myPickups: async () => (await rpc<Row[]>(sb, 'my_pickups')).map(toPickup),
    getPickup: async (id) => toPickup(await rpc<Row>(sb, 'get_pickup', { p_id: id })),
    collectorPhone: (id) => rpc<string>(sb, 'pickup_collector_phone', { p_id: id }),
    setKeepCollector: async (orgId, keep) => { await rpc(sb, 'set_keep_collector', { p_org: orgId, p_keep: keep }); },
    requestDifferent: async (id, reason, note) => toPickup(await rpc<Row>(sb, 'request_different_collector', { p_id: id, p_reason: reason, p_note: note })),
    markNoShow: async (id, note) => toPickup(await rpc<Row>(sb, 'mark_no_show', { p_id: id, p_note: note })),
    householdAction: async (id, action, note) => { await rpc(sb, 'household_pickup_action', { p_id: id, p_action: action, p_note: note ?? null }); },
    review: async (id, rating, comment) => { await rpc(sb, 'review_pickup', { p_id: id, p_rating: rating, p_comment: comment }); },
    setReminder: async (days) => { await rpc(sb, 'set_repeat_reminder', { p_days: days }); },
    reportIncident: async (id, category, note) => { await rpc(sb, 'report_incident', { p_id: id, p_category: category, p_note: note }); },
    invitePreview: async (token) => toIdentity(await rpc<Row>(sb, 'invite_preview', { p_token: token })) as CollectorIdentity,
    redeemInvite: async (token) => toIdentity(await rpc<Row>(sb, 'redeem_invite', { p_token: token })) as CollectorIdentity,
    async collectorMe() {
      const r = await rpc<Row>(sb, 'collector_home_me');
      const prof = r.profile as Row | null;
      return {
        profile: prof && prof.partner_id ? { ...(toIdentity(prof) as CollectorIdentity), accepts: !!prof.accepts } : null,
        pincodes: (r.pincodes as string[]) ?? [],
        zones: ((r.zones as Row[]) ?? []).map((z) => ({ id: s(z.id), name: s(z.name) })),
        verified: !!r.verified,
        drives: ((r.drives as Row[]) ?? []).map((d) => ({ id: s(d.id), societyName: s(d.society_name), pincode: s(d.pincode), locality: s(d.locality), startsAt: s(d.starts_at), endsAt: s(d.ends_at) })),
        reviews: ((r.reviews as Row[]) ?? []).map((w) => ({ rating: n(w.rating), comment: ns(w.comment), at: s(w.at) })),
      };
    },
    serviceZones: async () => (await rpc<Row[]>(sb, 'list_service_zones')).map((z) => ({ id: s(z.id), name: s(z.name), city: s(z.city), pincodes: (z.pincodes as string[]) ?? [] })),
    collectorSetup: (p) => rpc<string>(sb, 'collector_home_setup', { p_payload: { display_name: p.displayName, accepts: p.accepts, pincodes: p.pincodes,
      ...(p.zoneIds ? { zone_ids: p.zoneIds } : {}) } }),
    createDrive: (p) => rpc<string>(sb, 'create_society_drive', { p_payload: { society_name: p.societyName, pincode: p.pincode, locality: p.locality, starts_at: p.startsAt, ends_at: p.endsAt } }),
    myRoute: async (date) => (await rpc<Row[]>(sb, 'my_route', { p_date: date ?? null })).map(toPickup),
    assignedPickups: async () => (await rpc<Row[]>(sb, 'my_assigned_pickups')).map(toPickup),
    respond: (id, accept, reason) => rpc<string>(sb, 'collector_respond', { p_id: id, p_accept: accept, p_reason: reason }),
    collectorAction: (id, action, payload = {}) => rpc<string>(sb, 'collector_pickup_action', { p_id: id, p_action: action, p_payload: payload }),
    householdPhone: (id) => rpc<string>(sb, 'stop_household_phone', { p_id: id }),
    async stopPayment(id) {
      const r = await rpc<Row>(sb, 'stop_payment_details', { p_id: id });
      return { payoutMode: (ns(r.payout_mode) ?? 'either') as PayoutMode, upiId: ns(r.upi_id) };
    },
    async createInvite() {
      const r = await rpc<Row>(sb, 'create_invite');
      return { token: s(r.token), expiresAt: s(r.expires_at) };
    },
  };
}
