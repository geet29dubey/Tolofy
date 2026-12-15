import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocalDb } from '@/db';
import { newToken } from '@/db/ids';
import { devApi as devTrader } from '@/features/trader/hooks';
import { useSessionStore } from '@/stores/session';
import type { TrustApi } from './api';
import { loadDisputes, openDisputeFor, stepDispute } from './devStore';
import { suppressCell, type Verification, type RateCell, type ReputationCard, type SharedReputation } from './types';

const SHARES = 'tolofy.devReputation.v1';
type Share = { id: string; token: string; expiresAt: string; revokedAt: string | null; createdAt: string; card: SharedReputation };
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

async function shares(): Promise<Share[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(SHARES)) ?? '[]') as Share[];
  } catch {
    return [];
  }
}
async function saveShares(v: Share[]) {
  try {
    await AsyncStorage.setItem(SHARES, JSON.stringify(v));
  } catch {
    // dev only
  }
}

async function card(days: number): Promise<ReputationCard> {
  const since = Date.now() - days * 86_400_000;
  const { repo } = await getLocalDb();
  const entries = (await repo.listEntries()).filter((e) => !e.sample && new Date(e.occurredAt).getTime() > since);
  const disputes = (await loadDisputes()).filter((d) => new Date(d.createdAt).getTime() > since);
  const trader = useSessionStore.getState().entitlements.some((m) => m === 'trader' || m === 'trader_plus');
  const settlements = trader ? (await devTrader().settlements()).filter((x) => x.side === 'payable') : [];
  return {
    periodDays: days,
    confirmedReceipts: entries.filter((e) => e.receiptStatus === 'confirmed').length,
    confirmedWeighments: 0,
    selfReportedEntries: entries.filter((e) => e.receiptStatus !== 'confirmed').length,
    settlementsDue: settlements.length,
    settlementsOnTime: settlements.filter((x) => x.state === 'paid').length,
    disputesTotal: disputes.length,
    disputesResolved: disputes.filter((d) => d.status === 'resolved').length,
    loads: 0,
    avgLoadVariancePct: null,
  };
}

const VERIFY = 'tolofy.devVerifications.v1';
async function verifications(): Promise<Verification[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(VERIFY)) ?? '[]') as Verification[];
  } catch {
    return [];
  }
}

/** Development stand-in: same rules, local data, sample rate cells labelled as such by the screen. */
export const devTrustApi: TrustApi = {
  isSample: true,
  myVerifications: async () => {
    const all = await verifications();
    return all.length ? [all[all.length - 1]!] : [];
  },
  async submitVerification(p) {
    const all = await verifications();
    const last = all[all.length - 1];
    if (last?.status === 'submitted') throw Object.assign(new Error('your ID is already being checked'), { code: '55000' });
    if (last?.status === 'approved') throw Object.assign(new Error('your ID is already verified'), { code: '55000' });
    if (!p.frontPath) throw Object.assign(new Error('add a photo of the ID'), { code: '22023' });
    const v: Verification = { id: newToken(), kind: 'id_proof', status: 'submitted', idType: p.idType, submittedAt: new Date().toISOString(), reviewedAt: null, reviewNote: null };
    try {
      await AsyncStorage.setItem(VERIFY, JSON.stringify([...all, v]));
    } catch {
      // dev only
    }
    return v.id;
  },
  myDisputes: async () => copy(await loadDisputes()),
  async ownerAction(id, action, note, evidence, resolution) {
    if (action === 'respond') await stepDispute(id, 'responded', 'owner', 'response', note, evidence);
    else if (action === 'evidence') await stepDispute(id, 'evidence_added', 'owner', 'evidence', note, evidence);
    else await stepDispute(id, 'resolved', 'owner', 'resolved', note, evidence, resolution ?? null);
  },
  async counterpartyAction(token, action, note) {
    let d = await openDisputeFor('receipt', token);
    if (!d) {
      const w = await devTrader().devPublicWeighment(token);
      if (w?.dispute) d = (await loadDisputes()).find((x) => x.id === w.dispute!.id) ?? null;
    }
    if (!d || d.status === 'resolved' || d.status === 'withdrawn') throw Object.assign(new Error('no open dispute'), { code: 'P0002' });
    if (action === 'evidence') await stepDispute(d.id, 'evidence_added', 'counterparty', 'evidence', note);
    else await stepDispute(d.id, 'withdrawn', 'counterparty', 'withdrawn', note);
  },
  publicWeighment: (token) => devTrader().devPublicWeighment(token),
  acknowledgeWeighment: (token, action, kg, note) => devTrader().devAckWeighment(token, action, kg, note),
  async myReputation(days = 180) {
    const list = await shares();
    return { ...(await card(days)), shares: list.map(({ card: _c, ...rest }) => rest) };
  },
  async shareReputation(days, valid) {
    const list = await shares();
    const token = newToken();
    const profile = useSessionStore.getState().profile;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + valid * 86_400_000).toISOString();
    list.unshift({ id: token, token, createdAt: now.toISOString(), expiresAt, revokedAt: null,
      card: { ...(await card(days)), businessName: profile?.name ?? '', area: profile?.area ?? '', sharedAt: now.toISOString(), expiresAt, sample: true } });
    await saveShares(list);
    return token;
  },
  async revokeReputation(id) {
    const list = await shares();
    const s = list.find((x) => x.id === id);
    if (s) s.revokedAt = new Date().toISOString();
    await saveShares(list);
  },
  async sharedReputation(token) {
    const s = (await shares()).find((x) => x.token === token);
    return s && !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now() ? s.card : null;
  },
  async rates(grade) {
    const region = (useSessionStore.getState().profile?.pincode ?? '110001').slice(0, 2);
    const other = region === '11' ? '12' : '11';
    const base = grade.length * 137 % 900 + 800; // stable sample figure per grade
    const months = [1, 2, 3].map((k) => {
      const d = new Date();
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() - k);
      return d.toISOString().slice(0, 10);
    });
    const cells: RateCell[] = [];
    months.forEach((m, i) => {
      cells.push(suppressCell({ month: m, region, direction: 'sell', n: 24 - i * 4, orgs: 7 - i, p10Paise: base + 80, medianPaise: base + 150 - i * 10, p90Paise: base + 240 }));
      cells.push(suppressCell({ month: m, region, direction: 'buy', n: 30 - i * 5, orgs: 8 - i, p10Paise: base - 120, medianPaise: base - 40 - i * 10, p90Paise: base + 30 }));
      cells.push(suppressCell({ month: m, region: other, direction: 'sell', n: 11, orgs: 3, p10Paise: 0, medianPaise: 0, p90Paise: 0 }));
    });
    return cells;
  },
};
