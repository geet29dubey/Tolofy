import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '@/api/supabase';
import type { IdType } from '@/features/trust/types';
import { useSessionStore } from '@/stores/session';

/**
 * Tolofy staff tools. Every call is checked on the server (public.staff_members); the app only hides the
 * entry point for everyone else. There is no sample mode: staff tools need the real database.
 */
export interface PendingId {
  id: string;
  orgId: string;
  business: string;
  area: string;
  pincode: string;
  phone: string | null;
  collectorName: string | null;
  idType: IdType | null;
  frontPath: string;
  backPath: string | null;
  submittedAt: string;
  earlierRejections: number;
}
export interface ReviewedId { id: string; business: string; status: 'approved' | 'rejected'; idType: IdType | null; reviewNote: string | null; reviewedAt: string }
export interface AdminSlot { id: string; weekday: number; start: string; end: string; capacity: number; active: boolean }
export interface AdminZone { id: string; name: string; city: string; pincodes: string[]; active: boolean; collectors: number; slots: AdminSlot[] }
export type CoverageProblem = 'no_area' | 'no_times' | 'no_times_soon' | 'no_collectors' | 'none_serving' | 'none_verified' | 'none_accepting' | 'no_eligible';
export interface Coverage {
  pincode: string;
  problems: CoverageProblem[];
  zones: { id: string; name: string; city: string; active: boolean; activeSlots: number }[];
  slots: { slotId: string; date: string; windowStart: string; windowEnd: string; capacity: number; taken: number; eligible: number }[];
  collectors: { orgId: string; name: string; business: string; accepts: boolean; verified: boolean; idPending: boolean; serves: boolean; businessPincode: string }[];
}
export interface StaffMember { userId: string; phone: string; note: string | null; addedAt: string }

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? '' : String(v));
const ns = (v: unknown) => (v == null ? null : String(v));
const n = (v: unknown) => Number(v ?? 0);

async function rpc<T>(sb: SupabaseClient, fn: string, args: Row = {}): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}
const need = (): SupabaseClient => {
  const sb = getSupabase();
  if (!sb) throw new Error('Staff tools need the Tolofy server.');
  return sb;
};

export const adminApi = {
  async isStaff(): Promise<boolean> {
    const sb = getSupabase();
    return sb ? !!(await rpc<boolean>(sb, 'is_staff')) : false;
  },
  async verifications(): Promise<{ pending: PendingId[]; recent: ReviewedId[] }> {
    const r = await rpc<Row>(need(), 'admin_verifications');
    return {
      pending: ((r.pending as Row[]) ?? []).map((x) => ({ id: s(x.id), orgId: s(x.org_id), business: s(x.business), area: s(x.area), pincode: s(x.pincode),
        phone: ns(x.phone), collectorName: ns(x.collector_name), idType: ns(x.id_type) as IdType | null, frontPath: s(x.front_path), backPath: ns(x.back_path),
        submittedAt: s(x.submitted_at), earlierRejections: n(x.earlier_rejections) })),
      recent: ((r.recent as Row[]) ?? []).map((x) => ({ id: s(x.id), business: s(x.business), status: s(x.status) as 'approved', idType: ns(x.id_type) as IdType | null,
        reviewNote: ns(x.review_note), reviewedAt: s(x.reviewed_at) })),
    };
  },
  review: async (id: string, approve: boolean, note: string | null) => { await rpc(need(), 'admin_review_verification', { p_id: id, p_approve: approve, p_note: note }); },
  async photoUrl(path: string): Promise<string | null> {
    const { data } = await need().storage.from('verification-docs').createSignedUrl(path, 300);
    return data?.signedUrl ?? null;
  },
  async zones(): Promise<AdminZone[]> {
    return ((await rpc<Row[]>(need(), 'admin_zones')) ?? []).map((z) => ({ id: s(z.id), name: s(z.name), city: s(z.city), pincodes: (z.pincodes as string[]) ?? [],
      active: !!z.active, collectors: n(z.collectors),
      slots: ((z.slots as Row[]) ?? []).map((x) => ({ id: s(x.id), weekday: n(x.weekday), start: s(x.start), end: s(x.end), capacity: n(x.capacity), active: !!x.active })) }));
  },
  saveZone: (id: string | null, z: { name: string; city: string; pincodes: string[]; active?: boolean }) =>
    rpc<string>(need(), 'admin_save_zone', { p_id: id, p_payload: z }),
  addSlots: (zoneId: string, p: { weekdays: number[]; start: string; end: string; capacity: number }) => rpc<number>(need(), 'admin_add_slots', { p_zone: zoneId, p_payload: p }),
  setSlotActive: async (id: string, active: boolean) => { await rpc(need(), 'admin_set_slot_active', { p_slot: id, p_active: active }); },
  async coverage(pincode: string): Promise<Coverage> {
    const r = await rpc<Row>(need(), 'admin_coverage', { p_pincode: pincode });
    return {
      pincode: s(r.pincode), problems: (r.problems as CoverageProblem[]) ?? [],
      zones: ((r.zones as Row[]) ?? []).map((z) => ({ id: s(z.id), name: s(z.name), city: s(z.city), active: !!z.active, activeSlots: n(z.active_slots) })),
      slots: ((r.slots as Row[]) ?? []).map((x) => ({ slotId: s(x.slot_id), date: s(x.date), windowStart: s(x.window_start), windowEnd: s(x.window_end),
        capacity: n(x.capacity), taken: n(x.taken), eligible: n(x.eligible) })),
      collectors: ((r.collectors as Row[]) ?? []).map((c) => ({ orgId: s(c.org_id), name: s(c.name), business: s(c.business), accepts: !!c.accepts, verified: !!c.verified,
        idPending: !!c.id_pending, serves: !!c.serves, businessPincode: s(c.business_pincode) })),
    };
  },
  async staff(): Promise<StaffMember[]> {
    return ((await rpc<Row[]>(need(), 'admin_staff')) ?? []).map((m) => ({ userId: s(m.user_id), phone: s(m.phone), note: ns(m.note), addedAt: s(m.added_at) }));
  },
  addStaff: async (phone: string, note: string | null) => { await rpc(need(), 'admin_add_staff', { p_phone: phone, p_note: note }); },
  removeStaff: async (userId: string) => { await rpc(need(), 'admin_remove_staff', { p_user: userId }); },
};

export const useIsStaff = () => {
  const userId = useSessionStore((st) => st.userId);
  return useQuery({ queryKey: ['admin', 'is-staff', userId], queryFn: () => adminApi.isStaff(), enabled: !!userId && !!getSupabase(), staleTime: 300_000 });
};
export const useAdminVerifications = () => useQuery({ queryKey: ['admin', 'ids'], queryFn: () => adminApi.verifications() });
export const useAdminZones = () => useQuery({ queryKey: ['admin', 'zones'], queryFn: () => adminApi.zones() });
export const useCoverage = (pincode: string | null) =>
  useQuery({ queryKey: ['admin', 'coverage', pincode], queryFn: () => adminApi.coverage(pincode!), enabled: !!pincode, retry: false });
export const useAdminStaff = () => useQuery({ queryKey: ['admin', 'staff'], queryFn: () => adminApi.staff() });
export const useIdPhoto = (path: string | null) =>
  useQuery({ queryKey: ['admin', 'photo', path], queryFn: () => adminApi.photoUrl(path!), enabled: !!path, staleTime: 240_000 });

export function useAdminMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }) });
}
