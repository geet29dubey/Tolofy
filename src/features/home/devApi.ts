import AsyncStorage from '@react-native-async-storage/async-storage';
import { newId } from '@/db/ids';
import { openDispute } from '@/features/trust/devStore';
import { toIstParts } from '@/lib/format';
import { useSessionStore } from '@/stores/session';
import type { HomeApi } from './api';
import { HOUSEHOLD_ALLOWED_GRADES, pickupCan, pickupTotalPaise } from './rules';
import type { CollectorIdentity, HouseholdMe, Pickup, PickupState, SocietyDrive } from './types';

/**
 * Development stand-in for Tolofy Home. One shared store (AsyncStorage / localStorage) plays
 * both sides so the flow can be tried on one device. Same rules as the server; data is sample.
 */
interface DevPickup extends Pickup {
  householdUser: string;
  addressId: string;
  preferredOrg: string | null;
  preferredUntil: string | null;
  assignedOrg: string | null;
  code: string;
  codeAttempts: number;
}
interface DevCollector extends CollectorIdentity { accepts: boolean; pincodes: string[] }
interface DevHome {
  households: Record<string, HouseholdMe & { preferredOrg: string | null }>;
  collectors: Record<string, DevCollector>;
  pickups: DevPickup[];
  drives: (SocietyDrive & { orgId: string; pincode: string })[];
  reviews: { orgId: string; rating: number; comment: string | null; at: string; pickupId: string }[];
}

export const DEV_HOME_KEY = 'tolofy.devHome.v1';
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = (message: string, code: string): never => { throw Object.assign(new Error(message), { code }); };
const me = () => useSessionStore.getState().userId ?? 'dev-user';
const now = () => new Date().toISOString();

async function load(): Promise<DevHome> {
  try {
    const raw = await AsyncStorage.getItem(DEV_HOME_KEY);
    if (raw) return JSON.parse(raw) as DevHome;
  } catch {
    // fall through
  }
  return { households: {}, collectors: {}, pickups: [], drives: [], reviews: [] };
}
const save = async (st: DevHome) => {
  try {
    await AsyncStorage.setItem(DEV_HOME_KEY, JSON.stringify(st));
  } catch {
    // dev only
  }
};

function identity(st: DevHome, org: string | null): CollectorIdentity | null {
  const c = org ? st.collectors[org] : undefined;
  if (!c) return null;
  const rs = st.reviews.filter((r) => r.orgId === org);
  const { accepts: _a, pincodes: _p, ...id } = c;
  return { ...id, rating: rs.length ? Math.round((rs.reduce((a, r) => a + r.rating, 0) / rs.length) * 10) / 10 : null, reviews: rs.length };
}

function move(p: DevPickup, to: PickupState, actor: 'household' | 'collector' | 'system', note: string | null = null) {
  if (!pickupCan(p.state, to)) fail(`a pickup cannot go from ${p.state} to ${to}`, '55000');
  p.state = to;
  p.events.push({ to, actor, note, at: now() });
}

const householdView = (st: DevHome, p: DevPickup): Pickup => {
  const { householdUser: _h, addressId: _a, preferredOrg: _p, preferredUntil: _u, assignedOrg, code, codeAttempts: _c, householdName: _n, householdPhone: _ph, address: _ad, ...rest } = p;
  return { ...rest, totalPaise: pickupTotalPaise(p.items), verifyCode: ['accepted', 'scheduled', 'missed'].includes(p.state) ? code : null,
    collector: identity(st, assignedOrg), reviewed: st.reviews.some((r) => r.pickupId === p.id), sample: true };
};
const collectorView = (p: DevPickup): Pickup => {
  const { householdUser: _h, addressId: _a, preferredOrg: _p, preferredUntil: _u, assignedOrg: _o, code: _c, codeAttempts: _x, verifyCode: _v, ...rest } = p;
  return { ...rest, totalPaise: pickupTotalPaise(p.items), sample: true };
};

const eligible = (st: DevHome, org: string, p: DevPickup) => {
  const c = st.collectors[org];
  return !!c && c.accepts && c.pincodes.includes(p.pincode);
};

/** Sample rate list for development, labelled (sample) on screen. Paise per kg. */
const SAMPLE_RATES: Record<string, [string, number | null, [number, number, number] | null]> = {
  akhbaar: ['paper', 1400, [1200, 1400, 1600]], gatta: ['paper', 1000, [800, 1000, 1150]], mixed_paper: ['paper', null, [600, 700, 900]],
  pet_clear: ['plastic', 1800, [1500, 1800, 2200]], hdpe_mixed: ['plastic', null, [1400, 1700, 2000]], pp_mixed: ['plastic', null, null],
  iron: ['metal', 2800, [2500, 2800, 3200]], aluminium: ['metal', 11000, [9500, 11000, 12500]], copper: ['metal', null, [52000, 58000, 64000]],
  brass: ['metal', null, [32000, 36000, 40000]], glass_mixed: ['glass', null, [100, 200, 300]],
};

export const devHomeApi: HomeApi = {
  isSample: true,
  async rateList() {
    const mine = (await load()).households[me()]?.preferredOrg ?? null;
    return Object.entries(SAMPLE_RATES).map(([gradeCode, [materialCode, k, l]]) => ({
      gradeCode, materialCode, kabadiwalaRatePaise: mine ? k : null,
      local: l ? { lowPaise: l[0], medianPaise: l[1], highPaise: l[2] } : null, sample: true,
    }));
  },
  async me() {
    const h = (await load()).households[me()];
    if (!h) return null;
    const st = await load();
    const { preferredOrg, ...rest } = h;
    return copy({ ...rest, myKabadiwala: identity(st, preferredOrg) });
  },
  async setup(p) {
    const st = await load();
    const prev = st.households[me()];
    st.households[me()] = { id: prev?.id ?? newId(), displayName: p.displayName, repeatReminderDays: prev?.repeatReminderDays ?? null, myKabadiwala: null,
      preferredOrg: prev?.preferredOrg ?? null, addresses: [...(prev?.addresses ?? []), { id: newId(), label: 'Home', address: p.address, pincode: p.pincode, locality: p.locality }] };
    await save(st);
  },
  async setKabadiwala(ref) {
    const st = await load();
    const h = st.households[me()] ?? fail('set up your household first', 'P0002');
    if (ref === null) h.preferredOrg = null;
    else h.preferredOrg = Object.entries(st.collectors).find(([, c]) => c.partnerId === ref.toUpperCase())?.[0] ?? fail('collector not found', 'P0002');
    await save(st);
  },
  async drives(pincode) {
    const st = await load();
    return copy(st.drives.filter((d) => d.pincode === pincode && new Date(d.endsAt) > new Date()).map((d) => ({ ...d, collector: identity(st, d.orgId) })));
  },
  async requestPickup(p) {
    const st = await load();
    const h = st.households[me()] ?? fail('set up your household first', 'P0002');
    const addr = h.addresses.find((a) => a.id === p.addressId) ?? fail('address not found', 'P0002');
    if (!p.items.length) fail('add at least one item', '22023');
    for (const i of p.items) if (!HOUSEHOLD_ALLOWED_GRADES.includes(i.gradeCode)) fail(`${i.gradeCode} cannot be picked up from homes`, '22023');
    const drive = p.societyDriveId ? st.drives.find((d) => d.id === p.societyDriveId) : undefined;
    const pref = drive?.orgId ?? h.preferredOrg;
    const id = newId();
    st.pickups.unshift({
      id, state: 'requested', pincode: addr.pincode, locality: addr.locality, windowStart: p.windowStart, windowEnd: p.windowEnd, scheduledFor: null, notes: p.notes,
      createdAt: now(), codeVerified: false, societyDrive: drive ? { societyName: drive.societyName, startsAt: drive.startsAt, endsAt: drive.endsAt } : null,
      items: p.items.map((i) => ({ id: newId(), gradeCode: i.gradeCode, estKg: i.estKg, actualKg: null, ratePaise: null, deductionPaise: 0, deductionReason: null })),
      totalPaise: 0, paidPaise: null, paymentMode: null, paymentRef: null, receipt: null, events: [{ to: 'requested', actor: 'household', note: null, at: now() }],
      householdUser: me(), addressId: addr.id, preferredOrg: pref ?? null,
      preferredUntil: drive ? drive.endsAt : pref ? new Date(Date.now() + 2 * 3_600_000).toISOString() : null,
      assignedOrg: null, code: String(Math.floor(Math.random() * 10000)).padStart(4, '0'), codeAttempts: 0,
      householdName: h.displayName, householdPhone: useSessionStore.getState().phone ?? '', address: addr.address,
    });
    await save(st);
    return id;
  },
  async myPickups() {
    const st = await load();
    return copy(st.pickups.filter((p) => p.householdUser === me()).map((p) => householdView(st, p)));
  },
  async householdAction(id, action, note = null) {
    const st = await load();
    const p = st.pickups.find((x) => x.id === id && x.householdUser === me()) ?? fail('pickup not found', 'P0002');
    if (action === 'cancel') move(p, 'cancelled', 'household', note);
    else if (action === 'accept_weights') move(p, 'customer_accepted', 'household', note);
    else if (action === 'decline_weights') move(p, 'rejected', 'household', note);
    else if (action === 'confirm_payment') {
      if (p.paidPaise == null) fail('the collector has not recorded the payment yet', '55000');
      move(p, 'payment_confirmed', 'household', note);
      const d = toIstParts(new Date()); // same IST date as the server's receipt numbers
      p.receipt = { receiptNo: `H${String(d.year).slice(2)}${String(d.month + 1).padStart(2, '0')}${String(d.day).padStart(2, '0')}-${p.id.slice(0, 6).toUpperCase()}`,
        totalPaise: pickupTotalPaise(p.items), paidPaise: p.paidPaise!, paymentMode: p.paymentMode ?? 'cash', paymentRef: p.paymentRef, createdAt: now() };
      move(p, 'closed', 'system');
    } else if (action === 'dispute') {
      move(p, 'disputed', 'household', note);
      await openDispute({ subjectType: 'pickup', subjectId: p.id, counterpartyName: p.householdName ?? null, reason: note ?? '', raisedBy: 'counterparty' });
    }
    await save(st);
  },
  async review(id, rating, comment) {
    const st = await load();
    const p = st.pickups.find((x) => x.id === id && x.householdUser === me() && x.state === 'closed') ?? fail('you can review a pickup after it is closed', '55000');
    if (st.reviews.some((r) => r.pickupId === id)) fail('already reviewed', '23505');
    st.reviews.push({ orgId: p.assignedOrg!, rating, comment, at: now(), pickupId: id });
    await save(st);
  },
  async setReminder(days) {
    const st = await load();
    const h = st.households[me()] ?? fail('set up your household first', 'P0002');
    h.repeatReminderDays = days;
    await save(st);
  },
  async reportIncident(id) {
    const st = await load();
    const p = st.pickups.find((x) => x.id === id) ?? fail('pickup not found', 'P0002');
    if (p.householdUser !== me() && p.assignedOrg !== me()) fail('pickup not found', 'P0002');
  },
  async collectorMe() {
    const st = await load();
    const c = st.collectors[me()];
    return copy({
      profile: c ? { ...(identity(st, me()) as CollectorIdentity), accepts: c.accepts } : null,
      pincodes: c?.pincodes ?? [],
      drives: st.drives.filter((d) => d.orgId === me() && new Date(d.endsAt) > new Date()),
      reviews: st.reviews.filter((r) => r.orgId === me()).map(({ rating, comment, at }) => ({ rating, comment, at })),
    });
  },
  async collectorSetup(p) {
    const st = await load();
    const prev = st.collectors[me()];
    const partnerId = prev?.partnerId ?? `TLF-${newId().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
    st.collectors[me()] = { orgId: me(), displayName: p.displayName, partnerId, photoPath: null, verified: [], confirmedReceipts: 0, rating: null, reviews: 0,
      accepts: p.accepts, pincodes: p.pincodes };
    await save(st);
    return partnerId;
  },
  async createDrive(p) {
    const st = await load();
    if (!st.collectors[me()]?.accepts) fail('turn on household pickups first', '55000');
    const id = newId();
    st.drives.push({ id, orgId: me(), ...p });
    await save(st);
    return id;
  },
  async openPickups() {
    const st = await load();
    return copy(st.pickups.filter((p) => p.state === 'requested' && eligible(st, me(), p)
      && (!p.preferredOrg || p.preferredOrg === me() || (p.preferredUntil && new Date(p.preferredUntil) < new Date())))
      .map((p) => ({ id: p.id, pincode: p.pincode, locality: p.locality, windowStart: p.windowStart, windowEnd: p.windowEnd, createdAt: p.createdAt,
        preferred: p.preferredOrg === me(), societyDrive: p.societyDrive?.societyName ?? null, items: p.items.map((i) => ({ gradeCode: i.gradeCode, estKg: i.estKg })) })));
  },
  async assignedPickups() {
    const st = await load();
    return copy(st.pickups.filter((p) => p.assignedOrg === me()).map(collectorView));
  },
  async collectorAction(id, action, payload = {}) {
    const st = await load();
    const p = st.pickups.find((x) => x.id === id) ?? fail('pickup not found', 'P0002');
    if (action === 'accept') {
      if (p.state !== 'requested' || !eligible(st, me(), p) || (p.preferredOrg && p.preferredOrg !== me() && p.preferredUntil && new Date(p.preferredUntil) > new Date())) {
        fail('this pickup is not available to you', '55000');
      }
      p.assignedOrg = me();
      move(p, 'accepted', 'collector');
      await save(st);
      return 'accepted';
    }
    if (p.assignedOrg !== me()) fail('pickup not found', 'P0002');
    let result: string = action;
    if (action === 'schedule') {
      p.scheduledFor = String(payload.scheduled_for);
      move(p, 'scheduled', 'collector');
    } else if (action === 'missed') move(p, 'missed', 'collector', (payload.note as string) ?? null);
    else if (action === 'cancel') move(p, 'cancelled', 'collector', (payload.note as string) ?? null);
    else if (action === 'verify_code') {
      if (p.state !== 'scheduled') fail('schedule the pickup first', '55000');
      if (p.codeAttempts >= 5) fail('too many wrong codes; ask the household to check the app', '54000');
      if (payload.code !== p.code) {
        p.codeAttempts += 1;
        result = 'wrong_code';
      } else p.codeVerified = true;
    } else if (action === 'submit_weights') {
      if (!p.codeVerified) fail('verify the household code before weighing', '55000');
      for (const w of (payload.items as { id: string; actual_kg: number; rate_paise: number; deduction_paise?: number; deduction_reason?: string }[]) ?? []) {
        const it = p.items.find((i) => i.id === w.id);
        if (it) Object.assign(it, { actualKg: Math.round(w.actual_kg * 10) / 10, ratePaise: w.rate_paise, deductionPaise: w.deduction_paise ?? 0, deductionReason: w.deduction_reason ?? null });
      }
      if (p.items.some((i) => i.actualKg == null || i.ratePaise == null)) fail('weigh every item', '22023');
      move(p, 'weighed', 'collector');
    } else if (action === 'record_payment') {
      if (p.state !== 'customer_accepted') fail('the household has not accepted the weights yet', '55000');
      p.paidPaise = pickupTotalPaise(p.items);
      p.paymentMode = (payload.mode as 'cash' | 'upi') ?? 'cash';
      p.paymentRef = (payload.ref as string) ?? null;
      p.events.push({ to: p.state, actor: 'collector', note: 'payment recorded', at: now() });
    }
    await save(st);
    return result;
  },
};
