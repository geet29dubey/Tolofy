import AsyncStorage from '@react-native-async-storage/async-storage';
import { newId } from '@/db/ids';
import type { Dispute, DisputeEvent, DisputeStatus } from './types';

/** Development-only dispute store shared by the dev trust and trader stand-ins. Same transitions as the server. */
const KEY = 'tolofy.devDisputes.v1';
let disputes: Dispute[] | null = null;

const ALLOWED: Record<DisputeStatus, DisputeStatus[]> = {
  raised: ['evidence_added', 'responded', 'withdrawn'],
  evidence_added: ['evidence_added', 'responded', 'withdrawn'],
  responded: ['evidence_added', 'resolved', 'withdrawn'],
  resolved: [],
  withdrawn: [],
};

export const disputeCan = (from: DisputeStatus, to: DisputeStatus) => ALLOWED[from].includes(to);

export async function loadDisputes(): Promise<Dispute[]> {
  if (disputes) return disputes;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    disputes = raw ? (JSON.parse(raw) as Dispute[]) : [];
  } catch {
    disputes = [];
  }
  return disputes;
}

async function save() {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(disputes));
  } catch {
    // dev only
  }
}

const event = (actor: DisputeEvent['actor'], kind: DisputeEvent['kind'], note: string | null, evidencePath: string | null = null): DisputeEvent => ({
  actor, kind, note, evidencePath, hasEvidence: !!evidencePath, at: new Date().toISOString(),
});

export async function openDispute(p: { subjectType: Dispute['subjectType']; subjectId: string; receiptToken?: string | null; counterpartyName?: string | null;
  disputedKg?: number | null; disputedPaise?: number | null; reason: string; raisedBy: Dispute['raisedBy'] }): Promise<string> {
  const all = await loadDisputes();
  const open = all.find((d) => d.subjectType === p.subjectType && d.subjectId === p.subjectId && d.status !== 'resolved' && d.status !== 'withdrawn');
  if (open) {
    open.events.push(event(p.raisedBy, 'evidence', p.reason));
    if (disputeCan(open.status, 'evidence_added')) open.status = 'evidence_added';
    await save();
    return open.id;
  }
  const d: Dispute = {
    id: newId(), subjectType: p.subjectType, subjectId: p.subjectId, raisedBy: p.raisedBy, counterpartyName: p.counterpartyName ?? null,
    status: 'raised', disputedKg: p.disputedKg ?? null, disputedPaise: p.disputedPaise ?? null, reason: p.reason, resolution: null,
    resolutionNote: null, createdAt: new Date().toISOString(), receiptToken: p.receiptToken ?? null, events: [event(p.raisedBy, 'raised', p.reason)],
  };
  all.unshift(d);
  await save();
  return d.id;
}

export async function stepDispute(id: string, to: DisputeStatus, actor: DisputeEvent['actor'], kind: DisputeEvent['kind'], note: string | null,
  evidencePath: string | null = null, resolution: Dispute['resolution'] = null) {
  const d = (await loadDisputes()).find((x) => x.id === id);
  if (!d) throw Object.assign(new Error('dispute not found'), { code: 'P0002' });
  if (!disputeCan(d.status, to)) throw Object.assign(new Error(`a dispute cannot go from ${d.status} to ${to}`), { code: '55000' });
  d.status = to;
  d.events.push(event(actor, kind, note, evidencePath));
  if (to === 'resolved') {
    d.resolution = resolution;
    d.resolutionNote = note;
  }
  await save();
}

export async function openDisputeFor(subjectType: Dispute['subjectType'], subjectId: string): Promise<Dispute | null> {
  return (await loadDisputes()).find((d) => d.subjectType === subjectType && d.subjectId === subjectId && d.status !== 'resolved' && d.status !== 'withdrawn') ?? null;
}

export async function latestDisputeFor(subjectType: Dispute['subjectType'], subjectId: string): Promise<Dispute | null> {
  return (await loadDisputes()).find((d) => d.subjectType === subjectType && d.subjectId === subjectId) ?? null;
}
