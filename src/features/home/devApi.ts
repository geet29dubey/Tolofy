import AsyncStorage from '@react-native-async-storage/async-storage';
import { newId } from '@/db/ids';
import { openDispute } from '@/features/trust/devStore';
import { toIstParts } from '@/lib/format';
import { useSessionStore } from '@/stores/session';
import type { HomeApi } from './api';
import { HOUSEHOLD_ALLOWED_GRADES, pickupCan, pickupTotalPaise } from './rules';
import type { AssignedCollector, CollectorIdentity, HouseholdMe, Pickup, PickupState, Slot, SocietyDrive } from './types';

/**
 * Development stand-in for Tolofy Home (no server). One shared store (AsyncStorage / localStorage) plays
 * both sides so the flow can be tried on one device. Statuses, phone masking and the main assignment rules
 * match the server; the ranking is simplified (kept/invited collector first, then fewest stops). The real
 * weighted score lives only on the server (private.assignment_candidates). Data is labelled sample.
 */
interface DevPickup extends Pickup {
  householdUser: string;
  householdPhone: string;
  addressId: string;
  assignedOrg: string | null;
  code: string;
  codeAttempts: number;
  /** Collectors taken off this pickup; never assigned to it again. */
  removed: string[];
}
interface DevCollector extends CollectorIdentity { accepts: boolean; pincodes: string[]; phone: string; sampleCollector?: boolean }
interface DevHousehold extends Omit<HouseholdMe, 'myKabadiwala' | 'keptCollector'> {
  preferredOrg: string | null;
  prefs: Record<string, { keep: boolean; avoidUntil: string | null }>;
}
interface DevHome {
  households: Record<string, DevHousehold>;
  collectors: Record<string, DevCollector>;
  pickups: DevPickup[];
  drives: (SocietyDrive & { orgId: string; pincode: string })[];
  reviews: { orgId: string; rating: number; comment: string | null; at: string; pickupId: string }[];
  invites: { token: string; orgId: string; expiresAt: string; usedBy: string | null }[];
  flags: { orgId: string; pickupId: string; kind: 'no_show' | 'decline'; at: string }[];
}

export const DEV_HOME_KEY = 'tolofy.devHome.v2';
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const fail = (message: string, code: string): never => { throw Object.assign(new Error(message), { code }); };
const me = () => useSessionStore.getState().userId ?? 'dev-user';
const now = () => new Date().toISOString();
const MIN = 60_000;

/** Same limits as the server's assignment_settings defaults. */
export const DEV_LIMITS = { maxStops: 6, keepAfter: 2, daysAhead: 7, leadMin: 60, phoneBeforeMin: 30, phoneAfterMin: 60, avoidDays: 30, inviteDays: 30 };
const SLOT_TIMES = [{ id: 'sample-am', start: 10, end: 12, capacity: 6 }, { id: 'sample-pm', start: 16, end: 18, capacity: 6 }];

/** Two sample collectors who serve every pincode, so a household can try the flow alone. */
const SAMPLE_COLLECTORS: DevCollector[] = [
  { orgId: 'sample-collector-1', displayName: 'Ramesh (sample)', partnerId: 'TLF-SAMP01', photoPath: null, verified: ['id_proof'], confirmedReceipts: 42,
    rating: null, reviews: 0, accepts: true, pincodes: ['*'], phone: '+919800000101', sampleCollector: true },
  { orgId: 'sample-collector-2', displayName: 'Salim (sample)', partnerId: 'TLF-SAMP02', photoPath: null, verified: ['id_proof'], confirmedReceipts: 7,
    rating: null, reviews: 0, accepts: true, pincodes: ['*'], phone: '+919800000102', sampleCollector: true },
];

async function load(): Promise<DevHome> {
  let st: DevHome = { households: {}, collectors: {}, pickups: [], drives: [], reviews: [], invites: [], flags: [] };
  try {
    const raw = await AsyncStorage.getItem(DEV_HOME_KEY);
    if (raw) st = { ...st, ...(JSON.parse(raw) as DevHome) };
  } catch {
    // fall through
  }
  for (const c of SAMPLE_COLLECTORS) st.collectors[c.orgId] ??= copy(c);
  return st;
}
const save = async (st: DevHome) => {
  try {
    await AsyncStorage.setItem(DEV_HOME_KEY, JSON.stringify(st));
  } catch {
    // dev only
  }
};

const UPI_RE = /^[a-z0-9._-]{2,64}@[a-z][a-z0-9]{1,63}$/;
const addressBusy = (st: DevHome, id: string) =>
  st.pickups.some((x) => x.addressId === id && ['requested', 'assigned', 'confirmed', 'en_route', 'weighed', 'disputed'].includes(x.state));
const maskPhone = (p: string | null | undefined) => (p ? `+91 ••••• •••${p.slice(-2)}` : null);

function identity(st: DevHome, org: string | null): CollectorIdentity | null {
  const c = org ? st.collectors[org] : undefined;
  if (!c) return null;
  const rs = st.reviews.filter((r) => r.orgId === org);
  const { accepts: _a, pincodes: _p, phone: _ph, sampleCollector: _s, ...id } = c;
  return { ...id, rating: rs.length ? Math.round((rs.reduce((a, r) => a + r.rating, 0) / rs.length) * 10) / 10 : null, reviews: rs.length };
}

function move(p: DevPickup, to: PickupState, actor: 'household' | 'collector' | 'system', note: string | null = null) {
  if (!pickupCan(p.state, to)) fail(`a pickup cannot go from ${p.state} to ${to}`, '55000');
  p.state = to;
  p.events.push({ to, actor, note, at: now() });
}

/** IST slot times as UTC instants. */
function slotWindow(date: string, slotId: string): { start: string; end: string; capacity: number } | null {
  const s = SLOT_TIMES.find((x) => x.id === slotId);
  const [y, m, d] = date.split('-').map(Number);
  if (!s || !y || !m || !d) return null;
  const at = (h: number) => new Date(Date.UTC(y, m - 1, d, h) - 5.5 * 3_600_000).toISOString();
  return { start: at(s.start), end: at(s.end), capacity: s.capacity };
}
function slotOccurrences(from = new Date()): { slotId: string; date: string; start: string; end: string; capacity: number }[] {
  const out = [];
  const ist = toIstParts(from);
  for (let i = 0; i <= DEV_LIMITS.daysAhead; i++) {
    const day = new Date(Date.UTC(ist.year, ist.month, ist.day + i));
    const date = day.toISOString().slice(0, 10);
    for (const s of SLOT_TIMES) {
      const w = slotWindow(date, s.id)!;
      if (new Date(w.start).getTime() >= from.getTime() + DEV_LIMITS.leadMin * MIN) out.push({ slotId: s.id, date, ...w });
    }
  }
  return out;
}

const active = (p: DevPickup) => ['assigned', 'confirmed', 'en_route'].includes(p.state);
const slotTaken = (st: DevHome, slotId: string, date: string, except?: string) =>
  st.pickups.filter((p) => p.id !== except && p.slotId === slotId && p.slotDate === date && p.assignedOrg && !['cancelled', 'no_show'].includes(p.state)).length;
const stopsFor = (st: DevHome, org: string, start: string, end: string, except?: string) =>
  st.pickups.filter((p) => p.id !== except && p.assignedOrg === org && active(p) && p.windowStart! < end && p.windowEnd! > start).length;

function canTake(st: DevHome, c: DevCollector, pincode: string, start: string, end: string, except?: string) {
  return c.accepts && c.verified.length > 0 && (c.pincodes.includes('*') || c.pincodes.includes(pincode)) && stopsFor(st, c.orgId, start, end, except) < DEV_LIMITS.maxStops;
}

/** Tries one slot occurrence; returns the collector or null. */
function assignTo(st: DevHome, p: DevPickup, slotId: string, date: string, reassign: boolean): string | null {
  const w = slotWindow(date, slotId);
  if (!w || slotTaken(st, slotId, date, p.id) >= w.capacity) return null;
  const h = st.households[p.householdUser];
  const prefOf = (org: string) => !!h && (h.preferredOrg === org || !!h.prefs[org]?.keep);
  const avoided = (org: string) => !!h?.prefs[org]?.avoidUntil && new Date(h.prefs[org]!.avoidUntil!) > new Date();
  const ranked = Object.values(st.collectors)
    .filter((c) => canTake(st, c, p.pincode, w.start, w.end, p.id) && !p.removed.includes(c.orgId) && !avoided(c.orgId))
    .sort((a, b) => Number(prefOf(b.orgId)) - Number(prefOf(a.orgId)) || Number(!!a.sampleCollector) - Number(!!b.sampleCollector)
      || stopsFor(st, a.orgId, w.start, w.end, p.id) - stopsFor(st, b.orgId, w.start, w.end, p.id) || a.orgId.localeCompare(b.orgId));
  const pick = ranked[0];
  if (!pick) return null;
  Object.assign(p, { assignedOrg: pick.orgId, slotId, slotDate: date, windowStart: w.start, windowEnd: w.end, assignedAt: now(), confirmedAt: null,
    waitlisted: false, code: String(Math.floor(Math.random() * 10000)).padStart(4, '0'), codeAttempts: 0, codeVerified: false });
  move(p, 'assigned', 'system', reassign ? 'reassigned' : 'booking');
  return pick.orgId;
}

/** Same slot while there is still time, else the next slots; nobody → waitlist. */
function reassign(st: DevHome, p: DevPickup, previous: string) {
  if (!p.removed.includes(previous)) p.removed.push(previous);
  p.assignedOrg = null;
  if (p.slotId && p.slotDate && p.windowEnd && new Date(p.windowEnd).getTime() > Date.now() + 30 * MIN && assignTo(st, p, p.slotId, p.slotDate, true)) return;
  for (const o of slotOccurrences()) {
    if (o.slotId === p.slotId && o.date === p.slotDate) continue;
    if (assignTo(st, p, o.slotId, o.date, true)) return;
  }
  p.waitlisted = true;
}

const phoneOpen = (p: DevPickup) => ['confirmed', 'en_route'].includes(p.state) && !!p.windowStart && !!p.windowEnd
  && Date.now() >= new Date(p.windowStart).getTime() - DEV_LIMITS.phoneBeforeMin * MIN && Date.now() <= new Date(p.windowEnd).getTime() + DEV_LIMITS.phoneAfterMin * MIN;

const completedTogether = (st: DevHome, p: DevPickup) =>
  st.pickups.filter((x) => x.householdUser === p.householdUser && x.assignedOrg === p.assignedOrg && x.state === 'completed').length;

const householdView = (st: DevHome, p: DevPickup): Pickup => {
  const { householdUser: _h, householdPhone: _hp, addressId: _a, assignedOrg, code, codeAttempts: _c, removed: _r, householdName: _n, address: _ad, pin: _pin, phoneMasked: _pm, ...rest } = p;
  const id = identity(st, assignedOrg);
  const together = completedTogether(st, p);
  const collector: AssignedCollector | null = id ? { ...id, phoneMasked: maskPhone(st.collectors[assignedOrg!]?.phone), completedTogether: together,
    kept: !!st.households[p.householdUser]?.prefs[assignedOrg!]?.keep } : null;
  return { ...rest, totalPaise: pickupTotalPaise(p.items), verifyCode: ['assigned', 'confirmed', 'en_route'].includes(p.state) ? code : null,
    collector, phoneAvailable: !!assignedOrg && phoneOpen(p), canKeep: !!assignedOrg && together >= DEV_LIMITS.keepAfter,
    canRequestDifferent: ['assigned', 'confirmed'].includes(p.state),
    canReportNoShow: ['assigned', 'confirmed', 'en_route'].includes(p.state) && !!p.windowStart && Date.now() >= new Date(p.windowStart).getTime(),
    reviewed: st.reviews.some((r) => r.pickupId === p.id), sample: true };
};
const collectorView = (p: DevPickup): Pickup => {
  const { householdUser: _h, householdPhone, addressId: _a, assignedOrg: _o, code: _c, codeAttempts: _x, removed: _r, verifyCode: _v, collector: _col, address, pin, ...rest } = p;
  const revealed = ['confirmed', 'en_route', 'weighed', 'completed', 'disputed'].includes(p.state);
  return { ...rest, totalPaise: pickupTotalPaise(p.items), phoneMasked: maskPhone(householdPhone), phoneAvailable: phoneOpen(p),
    address: revealed ? address : undefined, pin: revealed ? pin ?? null : null, sample: true };
};

/** Places waitlisted requests whose slot can now take them (the server does this every few minutes). */
function sweep(st: DevHome) {
  for (const p of st.pickups) {
    if (p.state === 'requested' && p.waitlisted && p.slotId && p.slotDate && p.windowStart && new Date(p.windowStart).getTime() > Date.now() + DEV_LIMITS.leadMin * MIN) {
      assignTo(st, p, p.slotId, p.slotDate, false);
    }
  }
}

/** Sample rate list for development, labelled (sample) on screen. Paise per kg. */
const SAMPLE_RATES: Record<string, [string, number | null, [number, number, number] | null]> = {
  akhbaar: ['paper', 1400, [1200, 1400, 1600]], gatta: ['paper', 1000, [800, 1000, 1150]], mixed_paper: ['paper', null, [600, 700, 900]],
  pet_clear: ['plastic', 1800, [1500, 1800, 2200]], hdpe_mixed: ['plastic', null, [1400, 1700, 2000]], pp_mixed: ['plastic', null, null],
  iron: ['metal', 2800, [2500, 2800, 3200]], aluminium: ['metal', 11000, [9500, 11000, 12500]], copper: ['metal', null, [52000, 58000, 64000]],
  brass: ['metal', null, [32000, 36000, 40000]], glass_mixed: ['glass', null, [100, 200, 300]],
};

const myHousehold = (st: DevHome) => st.households[me()] ?? fail('set up your household first', 'P0002');
const myPickup = (st: DevHome, id: string) => st.pickups.find((x) => x.id === id && x.householdUser === me()) ?? fail('pickup not found', 'P0002');
const myStop = (st: DevHome, id: string) => st.pickups.find((x) => x.id === id && x.assignedOrg === me()) ?? fail('pickup not found', 'P0002');

function newPickup(st: DevHome, h: DevHousehold, addressId: string | null | undefined, items: { gradeCode: string; estKg: number }[], notes: string | null): DevPickup {
  const addr = h.addresses.find((a) => !addressId || a.id === addressId) ?? fail('add your address first', 'P0002');
  if (!items.length) fail('add at least one item', '22023');
  for (const i of items) if (!HOUSEHOLD_ALLOWED_GRADES.includes(i.gradeCode)) fail(`${i.gradeCode} cannot be picked up from homes`, '22023');
  return {
    id: newId(), state: 'requested', pincode: addr.pincode, locality: addr.locality, windowStart: null, windowEnd: null, slotId: null, slotDate: null,
    assignedAt: null, confirmedAt: null, waitlisted: false, phoneAvailable: false, notes, createdAt: now(), codeVerified: false, societyDrive: null,
    items: items.map((i) => ({ id: newId(), gradeCode: i.gradeCode, estKg: i.estKg, actualKg: null, ratePaise: null, deductionPaise: 0, deductionReason: null })),
    totalPaise: 0, paidPaise: null, paymentMode: null, paymentRef: null, receipt: null, events: [{ to: 'requested', actor: 'household', note: null, at: now() }],
    householdUser: me(), householdPhone: useSessionStore.getState().phone ?? '', addressId: addr.id, assignedOrg: null, code: '', codeAttempts: 0, removed: [],
    householdName: h.displayName, address: addr.address, pin: addr.pin,
  };
}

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
    const st = await load();
    const h = st.households[me()];
    if (!h) return null;
    const { preferredOrg, prefs, ...rest } = h;
    const kept = Object.entries(prefs).find(([, v]) => v.keep)?.[0] ?? null;
    const busy = (id: string) => addressBusy(st, id);
    return copy({ ...rest, payoutMode: rest.payoutMode ?? 'either', upiId: rest.upiId ?? null,
      addresses: rest.addresses.map((a) => ({ ...a, busy: busy(a.id) })), myKabadiwala: identity(st, preferredOrg), keptCollector: identity(st, kept) });
  },
  async updateProfile(p) {
    const st = await load();
    const h = myHousehold(st);
    if (p.displayName !== undefined && (p.displayName.trim().length < 2 || p.displayName.trim().length > 60)) fail('enter a name of 2 to 60 letters', '22023');
    const upi = p.upiId === undefined ? h.upiId ?? null : p.upiId ? p.upiId.trim().toLowerCase() : null;
    if (upi && !UPI_RE.test(upi)) fail('enter a UPI ID like name@bank', '22023');
    const mode = p.payoutMode ?? h.payoutMode ?? 'either';
    if (mode === 'upi' && !upi) fail('add your UPI ID to be paid by UPI', '22023');
    Object.assign(h, { displayName: p.displayName?.trim() ?? h.displayName, materials: p.materials ?? h.materials, payoutMode: mode, upiId: upi });
    await save(st);
  },
  async saveAddress(id, a) {
    const st = await load();
    const h = myHousehold(st);
    if (a.address.trim().length < 5) fail('enter the full address', '22023');
    if (!/^[1-9]\d{5}$/.test(a.pincode)) fail('enter a 6-digit pincode', '22023');
    if (a.locality.trim().length < 2) fail('enter the area or locality', '22023');
    const pin = a.pin ? { lat: Math.round(a.pin.lat * 1000) / 1000, lng: Math.round(a.pin.lng * 1000) / 1000 } : null;
    const fields = { address: a.address.trim(), pincode: a.pincode, locality: a.locality.trim(), pin };
    if (!id) {
      if (h.addresses.length >= 5) fail('you can keep up to 5 addresses', '22023');
      const nid = newId();
      h.addresses.push({ id: nid, label: a.label?.trim() || 'Home', ...fields, busy: false });
      await save(st);
      return nid;
    }
    const cur = h.addresses.find((x) => x.id === id) ?? fail('address not found', 'P0002');
    if (addressBusy(st, id)) fail('this address has a pickup in progress; change it after the pickup', '55000');
    Object.assign(cur, fields, a.label?.trim() ? { label: a.label.trim() } : {});
    await save(st);
    return id;
  },
  async removeAddress(id) {
    const st = await load();
    const h = myHousehold(st);
    if (!h.addresses.some((x) => x.id === id)) fail('address not found', 'P0002');
    if (h.addresses.length <= 1) fail('keep at least one address', '55000');
    if (addressBusy(st, id)) fail('this address has a pickup in progress; remove it after the pickup', '55000');
    h.addresses = h.addresses.filter((x) => x.id !== id);
    await save(st);
  },
  async setup(p) {
    const st = await load();
    const prev = st.households[me()];
    const pin = p.pin ? { lat: Math.round(p.pin.lat * 1000) / 1000, lng: Math.round(p.pin.lng * 1000) / 1000 } : null;
    st.households[me()] = { id: prev?.id ?? newId(), displayName: p.displayName, repeatReminderDays: prev?.repeatReminderDays ?? null,
      materials: p.materials ?? prev?.materials ?? [], preferredOrg: prev?.preferredOrg ?? null, prefs: prev?.prefs ?? {},
      payoutMode: prev?.payoutMode ?? 'either', upiId: prev?.upiId ?? null,
      addresses: [...(prev?.addresses ?? []), { id: newId(), label: 'Home', address: p.address, pincode: p.pincode, locality: p.locality, pin, busy: false }] };
    await save(st);
  },
  async setKabadiwala(ref) {
    const st = await load();
    const h = myHousehold(st);
    if (ref === null) h.preferredOrg = null;
    else h.preferredOrg = Object.values(st.collectors).find((c) => c.partnerId === ref.toUpperCase())?.orgId ?? fail('collector not found', 'P0002');
    await save(st);
  },
  async drives(pincode) {
    const st = await load();
    return copy(st.drives.filter((d) => d.pincode === pincode && new Date(d.endsAt) > new Date()).map((d) => ({ ...d, collector: identity(st, d.orgId) })));
  },
  async availableSlots(addressId) {
    const st = await load();
    const h = myHousehold(st);
    const addr = h.addresses.find((a) => !addressId || a.id === addressId) ?? fail('add your address first', 'P0002');
    return slotOccurrences()
      .filter((o) => slotTaken(st, o.slotId, o.date) < o.capacity && Object.values(st.collectors).some((c) => canTake(st, c, addr.pincode, o.start, o.end)))
      .map((o): Slot => ({ slotId: o.slotId, date: o.date, windowStart: o.start, windowEnd: o.end, spotsLeft: o.capacity - slotTaken(st, o.slotId, o.date) }));
  },
  async bookSlot(b) {
    const st = await load();
    const h = myHousehold(st);
    const p = newPickup(st, h, b.addressId, b.items, b.notes);
    const occ = slotOccurrences().find((o) => o.slotId === b.slotId && o.date === b.date) ?? fail('pick a slot from the list', '22023');
    if (slotTaken(st, occ.slotId, occ.date) >= occ.capacity) fail('this slot just filled up; pick another', '55000');
    Object.assign(p, { slotId: occ.slotId, slotDate: occ.date, windowStart: occ.start, windowEnd: occ.end });
    st.pickups.unshift(p);
    if (!assignTo(st, p, occ.slotId, occ.date, false)) p.waitlisted = true;
    await save(st);
    return copy(householdView(st, p));
  },
  async moveToSlot(id, slotId, date) {
    const st = await load();
    const p = myPickup(st, id);
    if (p.state !== 'requested') fail('this pickup already has a collector', '55000');
    slotOccurrences().find((o) => o.slotId === slotId && o.date === date) ?? fail('pick a slot from the list', '22023');
    if (!assignTo(st, p, slotId, date, false)) fail('this slot just filled up; pick another', '55000');
    await save(st);
    return copy(householdView(st, p));
  },
  async joinDrive(p) {
    const st = await load();
    const h = myHousehold(st);
    const drive = st.drives.find((d) => d.id === p.societyDriveId) ?? fail('this society drive is not open', 'P0002');
    const pk = newPickup(st, h, p.addressId, p.items, p.notes);
    Object.assign(pk, { windowStart: drive.startsAt, windowEnd: drive.endsAt, assignedOrg: drive.orgId, assignedAt: now(),
      societyDrive: { societyName: drive.societyName, startsAt: drive.startsAt, endsAt: drive.endsAt }, code: String(Math.floor(Math.random() * 10000)).padStart(4, '0') });
    move(pk, 'assigned', 'system', 'society drive');
    st.pickups.unshift(pk);
    await save(st);
    return pk.id;
  },
  async myPickups() {
    const st = await load();
    sweep(st);
    await save(st);
    return copy(st.pickups.filter((p) => p.householdUser === me()).map((p) => householdView(st, p)));
  },
  async getPickup(id) {
    const st = await load();
    return copy(householdView(st, myPickup(st, id)));
  },
  async collectorPhone(id) {
    const st = await load();
    const p = myPickup(st, id);
    if (!p.assignedOrg || !phoneOpen(p)) fail('the number shows once the pickup is confirmed, close to the arrival time', '42501');
    return st.collectors[p.assignedOrg!]?.phone ?? '';
  },
  async setKeepCollector(orgId, keep) {
    const st = await load();
    const h = myHousehold(st);
    if (keep) {
      const n = st.pickups.filter((x) => x.householdUser === me() && x.assignedOrg === orgId && x.state === 'completed').length;
      if (n < DEV_LIMITS.keepAfter) fail(`you can keep a collector after ${DEV_LIMITS.keepAfter} completed pickups together`, '55000');
      for (const v of Object.values(h.prefs)) v.keep = false;
      h.prefs[orgId] = { keep: true, avoidUntil: null };
    } else if (h.prefs[orgId]) h.prefs[orgId]!.keep = false;
    await save(st);
  },
  async requestDifferent(id, reason, note) {
    const st = await load();
    const h = myHousehold(st);
    const p = myPickup(st, id);
    if (!['assigned', 'confirmed'].includes(p.state) || !p.assignedOrg) fail('a different collector can be asked for before the collector sets off', '55000');
    const prev = p.assignedOrg!;
    h.prefs[prev] = { keep: false, avoidUntil: new Date(Date.now() + DEV_LIMITS.avoidDays * 86_400_000).toISOString() };
    if (h.preferredOrg === prev) h.preferredOrg = null;
    move(p, 'requested', 'household', `different collector: ${reason}${note ? ` (${note})` : ''}`);
    reassign(st, p, prev);
    await save(st);
    return copy(householdView(st, p));
  },
  async markNoShow(id, note) {
    const st = await load();
    const p = myPickup(st, id);
    if (!['assigned', 'confirmed', 'en_route'].includes(p.state)) fail('this pickup cannot be marked as missed', '55000');
    if (!p.windowStart || Date.now() < new Date(p.windowStart).getTime()) fail('you can report this once the arrival window has started', '55000');
    const prev = p.assignedOrg!;
    move(p, 'no_show', 'household', note ?? 'collector did not come');
    st.flags.push({ orgId: prev, pickupId: p.id, kind: 'no_show', at: now() });
    move(p, 'requested', 'system', 'finding another collector');
    reassign(st, p, prev);
    await save(st);
    return copy(householdView(st, p));
  },
  async householdAction(id, action, note = null) {
    const st = await load();
    const p = myPickup(st, id);
    if (action === 'cancel') move(p, 'cancelled', 'household', note);
    else if (action === 'confirm') {
      if (p.state !== 'weighed') fail('the collector has not weighed yet', '55000');
      if (p.paidPaise == null) fail('the collector has not recorded the payment yet', '55000');
      move(p, 'completed', 'household', note);
      const d = toIstParts(new Date()); // same IST date as the server's receipt numbers
      p.receipt = { receiptNo: `H${String(d.year).slice(2)}${String(d.month + 1).padStart(2, '0')}${String(d.day).padStart(2, '0')}-${p.id.slice(0, 6).toUpperCase()}`,
        totalPaise: pickupTotalPaise(p.items), paidPaise: p.paidPaise!, paymentMode: p.paymentMode ?? 'cash', paymentRef: p.paymentRef, createdAt: now() };
    } else if (action === 'dispute') {
      move(p, 'disputed', 'household', note);
      await openDispute({ subjectType: 'pickup', subjectId: p.id, counterpartyName: p.householdName ?? null, reason: note ?? '', raisedBy: 'counterparty' });
    }
    await save(st);
  },
  async review(id, rating, comment) {
    const st = await load();
    const p = st.pickups.find((x) => x.id === id && x.householdUser === me() && x.state === 'completed') ?? fail('you can review a pickup after it is completed', '55000');
    if (st.reviews.some((r) => r.pickupId === id)) fail('already reviewed', '23505');
    st.reviews.push({ orgId: p.assignedOrg!, rating, comment, at: now(), pickupId: id });
    await save(st);
  },
  async setReminder(days) {
    const st = await load();
    myHousehold(st).repeatReminderDays = days;
    await save(st);
  },
  async reportIncident(id) {
    const st = await load();
    const p = st.pickups.find((x) => x.id === id) ?? fail('pickup not found', 'P0002');
    if (p.householdUser !== me() && p.assignedOrg !== me()) fail('pickup not found', 'P0002');
  },
  async invitePreview(token) {
    const st = await load();
    const inv = st.invites.find((i) => i.token === token && new Date(i.expiresAt) > new Date()) ?? fail('this invite link has expired', 'P0002');
    return copy(identity(st, inv.orgId)!);
  },
  async redeemInvite(token) {
    const st = await load();
    const h = myHousehold(st);
    const inv = st.invites.find((i) => i.token === token && new Date(i.expiresAt) > new Date()) ?? fail('this invite link has expired', 'P0002');
    if (inv.usedBy && inv.usedBy !== me()) fail('this invite link was already used', '55000');
    inv.usedBy = me();
    h.preferredOrg = inv.orgId;
    if (h.prefs[inv.orgId]) h.prefs[inv.orgId]!.avoidUntil = null;
    await save(st);
    return copy(identity(st, inv.orgId)!);
  },
  async collectorMe() {
    const st = await load();
    const c = st.collectors[me()];
    return copy({
      profile: c ? { ...(identity(st, me()) as CollectorIdentity), accepts: c.accepts } : null,
      pincodes: c?.pincodes ?? [],
      zones: [],
      verified: !!c,
      drives: st.drives.filter((d) => d.orgId === me() && new Date(d.endsAt) > new Date()),
      reviews: st.reviews.filter((r) => r.orgId === me()).map(({ rating, comment, at }) => ({ rating, comment, at })),
    });
  },
  serviceZones: async () => [],
  async collectorSetup(p) {
    const st = await load();
    const prev = st.collectors[me()];
    const partnerId = prev?.partnerId ?? `TLF-${newId().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
    // Sample mode treats a new collector as verified so the flow can be tried; on the server Tolofy approves the ID first.
    st.collectors[me()] = { orgId: me(), displayName: p.displayName, partnerId, photoPath: null, verified: ['id_proof'], confirmedReceipts: 0, rating: null, reviews: 0,
      accepts: p.accepts, pincodes: p.pincodes, phone: useSessionStore.getState().phone ?? '' };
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
  async myRoute(date) {
    const st = await load();
    const day = date ?? new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
    const ist = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10) : '');
    return copy(st.pickups.filter((p) => p.assignedOrg === me() && ist(p.windowStart) === day && !['cancelled', 'no_show'].includes(p.state))
      .sort((a, b) => (a.windowStart ?? '').localeCompare(b.windowStart ?? '')).map(collectorView));
  },
  async assignedPickups() {
    const st = await load();
    return copy(st.pickups.filter((p) => p.assignedOrg === me()).sort((a, b) => (a.windowStart ?? '').localeCompare(b.windowStart ?? '')).map(collectorView));
  },
  async respond(id, accept, reason) {
    const st = await load();
    const p = myStop(st, id);
    if (p.state !== 'assigned') fail('this stop is not waiting for your answer', '55000');
    if (accept) {
      p.confirmedAt = now();
      move(p, 'confirmed', 'collector');
    } else {
      st.flags.push({ orgId: me(), pickupId: id, kind: 'decline', at: now() });
      move(p, 'requested', 'collector', reason ? `declined: ${reason}` : 'declined');
      reassign(st, p, me());
    }
    await save(st);
    return accept ? 'confirmed' : 'declined';
  },
  async stopPayment(id) {
    const st = await load();
    const p = myStop(st, id);
    const h = st.households[p.householdUser];
    const mode = h?.payoutMode ?? 'either';
    return { payoutMode: mode, upiId: ['en_route', 'weighed'].includes(p.state) && mode !== 'cash' ? h?.upiId ?? null : null };
  },
  async householdPhone(id) {
    const st = await load();
    const p = myStop(st, id);
    if (!phoneOpen(p)) fail('the number shows once you accept the stop, close to the arrival time', '42501');
    return p.householdPhone;
  },
  async createInvite() {
    const st = await load();
    if (!st.collectors[me()]?.accepts) fail('turn on household pickups first', '55000');
    const token = newId().replace(/-/g, '') + newId().replace(/-/g, '').slice(0, 8);
    const expiresAt = new Date(Date.now() + DEV_LIMITS.inviteDays * 86_400_000).toISOString();
    st.invites.push({ token, orgId: me(), expiresAt, usedBy: null });
    await save(st);
    return { token, expiresAt };
  },
  async collectorAction(id, action, payload = {}) {
    const st = await load();
    const p = myStop(st, id);
    let result: string = action;
    if (action === 'start') move(p, 'en_route', 'collector');
    else if (action === 'cancel') {
      if (p.state !== 'confirmed') fail('only an accepted stop can be given up', '55000');
      st.flags.push({ orgId: me(), pickupId: id, kind: 'decline', at: now() });
      move(p, 'requested', 'collector', 'gave up');
      reassign(st, p, me());
    } else if (action === 'household_absent') {
      if (!['confirmed', 'en_route'].includes(p.state) || !p.windowStart || Date.now() < new Date(p.windowStart).getTime()) fail('you can report this during the arrival window', '55000');
      move(p, 'cancelled', 'collector', 'household not home');
    } else if (action === 'verify_code') {
      if (p.state !== 'en_route') fail('tap "On my way" first', '55000');
      if (p.codeAttempts >= 5) fail('too many wrong codes; ask the household to check the app', '54000');
      if (payload.code !== p.code) {
        p.codeAttempts += 1;
        result = 'wrong_code';
      } else p.codeVerified = true;
    } else if (action === 'submit_weights') {
      if (p.state !== 'en_route' || !p.codeVerified) fail('verify the household code before weighing', '55000');
      for (const w of (payload.items as { id: string; actual_kg: number; rate_paise: number; deduction_paise?: number; deduction_reason?: string }[]) ?? []) {
        const it = p.items.find((i) => i.id === w.id);
        if (it) Object.assign(it, { actualKg: Math.round(w.actual_kg * 10) / 10, ratePaise: w.rate_paise, deductionPaise: w.deduction_paise ?? 0, deductionReason: w.deduction_reason ?? null });
      }
      if (p.items.some((i) => i.actualKg == null || i.ratePaise == null)) fail('weigh every item', '22023');
      move(p, 'weighed', 'collector');
    } else if (action === 'record_payment') {
      if (p.state !== 'weighed') fail('weigh the items first', '55000');
      if (!['cash', 'upi'].includes(String(payload.mode))) fail('choose cash or UPI', '22023');
      p.paidPaise = pickupTotalPaise(p.items);
      p.paymentMode = payload.mode as 'cash' | 'upi';
      p.paymentRef = (payload.ref as string) ?? null;
      p.events.push({ to: p.state, actor: 'collector', note: 'payment recorded', at: now() });
    }
    await save(st);
    return result;
  },
};
