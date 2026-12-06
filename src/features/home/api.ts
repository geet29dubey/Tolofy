import type { SupabaseClient } from '@supabase/supabase-js';
import type { CollectorHomeMe, CollectorIdentity, HouseholdMe, OpenPickup, Pickup, SocietyDrive, HouseholdRate } from './types';
import type { CollectorAction, HouseholdAction } from './rules';

export interface NewPickup {
  addressId: string;
  items: { gradeCode: string; estKg: number; photoPath?: string | null }[];
  windowStart: string | null;
  windowEnd: string | null;
  societyDriveId: string | null;
  notes: string | null;
}

export interface HomeApi {
  readonly isSample: boolean;
  me(): Promise<HouseholdMe | null>;
  rateList(): Promise<HouseholdRate[]>;
  setup(p: { displayName: string; address: string; pincode: string; locality: string }): Promise<void>;
  setKabadiwala(ref: string | null): Promise<void>;
  drives(pincode: string): Promise<SocietyDrive[]>;
  requestPickup(p: NewPickup, key: string): Promise<string>;
  myPickups(): Promise<Pickup[]>;
  householdAction(id: string, action: HouseholdAction, note?: string | null): Promise<void>;
  review(id: string, rating: number, comment: string | null): Promise<void>;
  setReminder(days: number | null): Promise<void>;
  reportIncident(id: string, category: string, note: string): Promise<void>;
  collectorMe(): Promise<CollectorHomeMe>;
  collectorSetup(p: { displayName: string; accepts: boolean; pincodes: string[] }): Promise<string>;
  createDrive(p: { societyName: string; pincode: string; locality: string; startsAt: string; endsAt: string }): Promise<string>;
  openPickups(): Promise<OpenPickup[]>;
  assignedPickups(): Promise<Pickup[]>;
  collectorAction(id: string, action: CollectorAction, payload?: Record<string, unknown>): Promise<string>;
}

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => (v == null ? '' : String(v));
const ns = (v: unknown) => (v == null ? null : String(v));
const nn = (v: unknown) => (v == null ? null : Number(v));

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

const toPickup = (r: Row): Pickup => ({
  id: s(r.id), state: s(r.state) as Pickup['state'], pincode: s(r.pincode), locality: s(r.locality), windowStart: ns(r.window_start), windowEnd: ns(r.window_end),
  scheduledFor: ns(r.scheduled_for), notes: ns(r.notes), createdAt: s(r.created_at), codeVerified: !!r.code_verified,
  societyDrive: r.society_drive ? { societyName: s((r.society_drive as Row).society_name), startsAt: s((r.society_drive as Row).starts_at), endsAt: s((r.society_drive as Row).ends_at) } : null,
  items: ((r.items as Row[]) ?? []).map((i) => ({ id: s(i.id), gradeCode: s(i.grade_code), estKg: n(i.est_kg), actualKg: nn(i.actual_kg), ratePaise: nn(i.rate_paise),
    deductionPaise: n(i.deduction_paise), deductionReason: ns(i.deduction_reason) })),
  totalPaise: n(r.total_paise), paidPaise: nn(r.paid_paise), paymentMode: ns(r.payment_mode) as Pickup['paymentMode'], paymentRef: ns(r.payment_ref),
  receipt: r.receipt ? { receiptNo: s((r.receipt as Row).receipt_no), totalPaise: n((r.receipt as Row).total_paise), paidPaise: n((r.receipt as Row).paid_paise),
    paymentMode: s((r.receipt as Row).payment_mode), paymentRef: ns((r.receipt as Row).payment_ref), createdAt: s((r.receipt as Row).created_at) } : null,
  events: ((r.events as Row[]) ?? []).map((e) => ({ to: s(e.to) as Pickup['state'], actor: s(e.actor) as 'household', note: ns(e.note), at: s(e.at) })),
  verifyCode: ns(r.verify_code), collector: toIdentity(r.collector), reviewed: !!r.reviewed,
  householdName: r.household_name ? s(r.household_name) : undefined, householdPhone: r.household_phone ? s(r.household_phone) : undefined,
  address: r.address ? s(r.address) : undefined,
});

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
        return { id: s(r.id), displayName: s(r.display_name), repeatReminderDays: nn(r.repeat_reminder_days),
          addresses: ((r.addresses as Row[]) ?? []).map((a) => ({ id: s(a.id), label: s(a.label), address: s(a.address), pincode: s(a.pincode), locality: s(a.locality) })),
          myKabadiwala: toIdentity(r.my_kabadiwala) };
      } catch (e) {
        if ((e as { code?: string }).code === 'P0002') return null;
        throw e;
      }
    },
    setup: async (p) => { await rpc(sb, 'household_setup', { p_payload: { display_name: p.displayName, address: p.address, pincode: p.pincode, locality: p.locality } }); },
    setKabadiwala: async (ref) => { await rpc(sb, 'set_my_kabadiwala', { p_ref: ref }); },
    async drives(pincode) {
      return ((await rpc<Row[]>(sb, 'list_society_drives', { p_pincode: pincode })) ?? []).map((d) => ({ id: s(d.id), societyName: s(d.society_name),
        locality: s(d.locality), startsAt: s(d.starts_at), endsAt: s(d.ends_at), collector: toIdentity(d.collector) }));
    },
    requestPickup: (p, key) => rpc<string>(sb, 'request_pickup', { p_idempotency_key: key, p_payload: { address_id: p.addressId,
      items: p.items.map((i) => ({ grade_code: i.gradeCode, est_kg: i.estKg, photo_path: i.photoPath ?? null })), window_start: p.windowStart,
      window_end: p.windowEnd, society_drive_id: p.societyDriveId, notes: p.notes } }),
    myPickups: async () => (await rpc<Row[]>(sb, 'my_pickups')).map(toPickup),
    householdAction: async (id, action, note) => { await rpc(sb, 'household_pickup_action', { p_id: id, p_action: action, p_note: note ?? null }); },
    review: async (id, rating, comment) => { await rpc(sb, 'review_pickup', { p_id: id, p_rating: rating, p_comment: comment }); },
    setReminder: async (days) => { await rpc(sb, 'set_repeat_reminder', { p_days: days }); },
    reportIncident: async (id, category, note) => { await rpc(sb, 'report_incident', { p_id: id, p_category: category, p_note: note }); },
    async collectorMe() {
      const r = await rpc<Row>(sb, 'collector_home_me');
      const prof = r.profile as Row | null;
      return {
        profile: prof && prof.partner_id ? { ...(toIdentity(prof) as CollectorIdentity), accepts: !!prof.accepts } : null,
        pincodes: (r.pincodes as string[]) ?? [],
        drives: ((r.drives as Row[]) ?? []).map((d) => ({ id: s(d.id), societyName: s(d.society_name), pincode: s(d.pincode), locality: s(d.locality), startsAt: s(d.starts_at), endsAt: s(d.ends_at) })),
        reviews: ((r.reviews as Row[]) ?? []).map((w) => ({ rating: n(w.rating), comment: ns(w.comment), at: s(w.at) })),
      };
    },
    collectorSetup: (p) => rpc<string>(sb, 'collector_home_setup', { p_payload: { display_name: p.displayName, accepts: p.accepts, pincodes: p.pincodes } }),
    createDrive: (p) => rpc<string>(sb, 'create_society_drive', { p_payload: { society_name: p.societyName, pincode: p.pincode, locality: p.locality, starts_at: p.startsAt, ends_at: p.endsAt } }),
    async openPickups() {
      return (await rpc<Row[]>(sb, 'list_open_pickups')).map((r) => ({ id: s(r.id), pincode: s(r.pincode), locality: s(r.locality), windowStart: ns(r.window_start),
        windowEnd: ns(r.window_end), createdAt: s(r.created_at), preferred: !!r.preferred, societyDrive: ns(r.society_drive),
        items: ((r.items as Row[]) ?? []).map((i) => ({ gradeCode: s(i.grade_code), estKg: n(i.est_kg) })) }));
    },
    assignedPickups: async () => (await rpc<Row[]>(sb, 'my_assigned_pickups')).map(toPickup),
    collectorAction: (id, action, payload = {}) => rpc<string>(sb, 'collector_pickup_action', { p_id: id, p_action: action, p_payload: payload }),
  };
}
